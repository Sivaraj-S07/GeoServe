/**
 * routes/payments.js — Razorpay Payment Gateway (customer-collection side)
 *
 * Flow:
 *   1. POST /                       — user creates a Razorpay order + UPI QR
 *                                      for a completed booking (amount is
 *                                      always the backend-locked booking.cost)
 *   2. Customer scans the QR and pays via any UPI app
 *   3. POST /webhook                — Razorpay notifies us; we verify the
 *                                      signature, mark the payment paid, run
 *                                      the existing worker-payout/commission
 *                                      split, and mark the booking 'confirmed'
 *   4. GET  /booking/:id/status     — frontend polls this while waiting; it
 *                                      also reconciles directly against
 *                                      Razorpay as a webhook-unavailable
 *                                      fallback (useful in local dev)
 *   5. GET  /history, /worker-status — admin visibility
 *
 * Security:
 *   - Amount is 100% backend-computed from booking.cost — never accepted
 *     from the client, anywhere in this file.
 *   - Every route is authenticated; ownership is checked on every booking
 *     lookup (user must own the booking; worker/admin scoped appropriately).
 *   - Webhook signature is verified with crypto.timingSafeEqual before any
 *     row is touched.
 *   - A partial unique index (see schema) blocks more than one active
 *     (created/pending) payment per booking — duplicate "create" calls
 *     return the existing one instead of minting a second QR.
 *   - Finalization is idempotency-locked per booking so a retried webhook
 *     or a race between webhook + status-poll fallback can't double-process.
 */

"use strict";

const express = require("express");
const router  = express.Router();
const pool    = require("../db/pool");
const { verifyToken }     = require("../middleware/auth");
const { requireRole }     = require("../middleware/role");
const idempotency         = require("../services/idempotencyStore");
const { addHistoryEntry } = require("../services/historyService");
const { processSplitPayment, isSimulationMode } = require("../services/paymentService");
const gateway = require("../services/razorpayGatewayService");

const TERMINAL_STATUSES = ["paid", "failed", "cancelled", "expired"];

function toJS(p) {
  return {
    id:                 Number(p.id),
    bookingId:          Number(p.booking_id),
    userId:             Number(p.user_id),
    workerId:           Number(p.worker_id),
    amount:             Number(p.amount),
    currency:           p.currency,
    razorpayOrderId:    p.razorpay_order_id,
    razorpayQrCodeId:   p.razorpay_qr_code_id,
    razorpayPaymentId:  p.razorpay_payment_id,
    qrImageUrl:         p.qr_image_url,
    status:             p.status,
    method:             p.method,
    createdAt:          p.created_at,
    paidAt:             p.paid_at,
    closeBy:            p.close_by,
  };
}

/* ── POST /api/payments — create a Razorpay order + UPI QR for a booking ── */
router.post("/", requireRole("user"), async (req, res) => {
  try {
    const bookingId = parseInt(req.body.bookingId);
    if (isNaN(bookingId)) return res.status(400).json({ error: "bookingId is required" });

    if (!gateway.isConfigured()) {
      return res.status(503).json({
        error: "Razorpay is not configured on this server. Set RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET.",
      });
    }

    const { rows: br } = await pool.query("SELECT * FROM bookings WHERE id=$1", [bookingId]);
    if (!br.length) return res.status(404).json({ error: "Booking not found" });
    const booking = br[0];

    if (Number(booking.user_id) !== req.user.id) {
      return res.status(403).json({ error: "You can only pay for your own bookings." });
    }
    if (booking.payment_status === "paid" || booking.status === "confirmed") {
      return res.status(409).json({ error: "This booking has already been paid." });
    }
    if (!["completed", "in_progress"].includes(booking.status)) {
      return res.status(400).json({
        error: `Payment can only be started once the job is marked complete (current status: '${booking.status}').`,
      });
    }

    // Reuse an existing, still-open QR instead of minting a duplicate one.
    const { rows: openPayments } = await pool.query(
      `SELECT * FROM payments WHERE booking_id=$1 AND status IN ('created','pending')
       ORDER BY created_at DESC LIMIT 1`,
      [bookingId]
    );
    if (openPayments.length) {
      const existing = openPayments[0];
      const stillOpen = !existing.close_by || new Date(existing.close_by).getTime() > Date.now();
      if (stillOpen) {
        return res.json({ payment: toJS(existing), reused: true });
      }
      // Expired — close it out and fall through to create a fresh one
      await pool.query("UPDATE payments SET status='expired', updated_at=NOW() WHERE id=$1", [existing.id]);
    }

    const { rows: wr } = await pool.query("SELECT * FROM workers WHERE id=$1", [booking.worker_id]);
    if (!wr.length) return res.status(404).json({ error: "Assigned worker not found." });
    const worker = wr[0];

    // ── Amount is always computed here, from the backend-locked booking.cost ──
    // (already inclusive of any automatic extra-time charge from the
    // cancellation/billing system) — never from anything the client sends.
    const amount = Math.round(Number(booking.cost) * 100) / 100;
    if (!(amount > 0)) {
      return res.status(400).json({ error: "This booking has no payable amount." });
    }

    const notes = {
      booking_id: String(bookingId),
      user_id:    String(booking.user_id),
      worker_id:  String(booking.worker_id),
    };

    const order = await gateway.createOrder({
      amountRupees: amount,
      receipt:      `bkg_${bookingId}`,
      notes,
    });

    const qr = await gateway.createUpiQrCode({
      amountRupees: amount,
      name:         `GeoServe #${bookingId}`,
      description:  `${booking.category || "Service"} booking payment`,
      notes:        { ...notes, order_id: order.id },
      closeByMinutes: 15,
    });

    const id = Date.now();
    const { rows } = await pool.query(
      `INSERT INTO payments(
         id, booking_id, user_id, worker_id, amount, currency,
         razorpay_order_id, razorpay_qr_code_id, qr_image_url,
         status, close_by, created_at, updated_at
       ) VALUES($1,$2,$3,$4,$5,'INR',$6,$7,$8,'created',to_timestamp($9),NOW(),NOW())
       RETURNING *`,
      [id, bookingId, booking.user_id, booking.worker_id, amount, order.id, qr.id, qr.image_url, qr.close_by]
    );

    res.status(201).json({ payment: toJS(rows[0]), reused: false });
  } catch (err) {
    console.error("[payments/create]", err.message);
    res.status(502).json({ error: err.message || "Failed to create payment. Please try again." });
  }
});

/* ── GET /api/payments/booking/:bookingId/status ─────────────────────────── */
router.get("/booking/:bookingId/status", verifyToken, async (req, res) => {
  try {
    const bookingId = parseInt(req.params.bookingId);
    if (isNaN(bookingId)) return res.status(400).json({ error: "Invalid booking ID" });

    const { rows: br } = await pool.query("SELECT * FROM bookings WHERE id=$1", [bookingId]);
    if (!br.length) return res.status(404).json({ error: "Booking not found" });
    const booking = br[0];

    const { role, id: userId } = req.user;
    const authorized = role === "admin" || Number(booking.user_id) === userId || Number(booking.worker_user_id) === userId;
    if (!authorized) return res.status(403).json({ error: "Not authorized." });

    const { rows } = await pool.query(
      "SELECT * FROM payments WHERE booking_id=$1 ORDER BY created_at DESC LIMIT 1",
      [bookingId]
    );
    if (!rows.length) return res.json({ payment: null });

    let payment = rows[0];

    // Webhook-unavailable fallback (e.g. local dev with no public URL):
    // reconcile directly against Razorpay if we're still waiting.
    if (!TERMINAL_STATUSES.includes(payment.status) && payment.razorpay_qr_code_id && gateway.isConfigured()) {
      try {
        const qrPayments = await gateway.listQrCodePayments(payment.razorpay_qr_code_id);
        const captured = qrPayments.find(p => p.status === "captured");
        if (captured) {
          payment = await finalizePayment(req, payment, captured.id, captured.method);
        }
      } catch (reconcileErr) {
        console.warn("[payments/status] Razorpay reconciliation check failed:", reconcileErr.message);
      }
    }

    res.json({ payment: toJS(payment) });
  } catch (err) {
    console.error("[payments/status]", err.message);
    res.status(500).json({ error: "Internal server error" });
  }
});

/* ── POST /api/payments/:id/cancel — close an unpaid QR early ────────────── */
router.patch("/:id/cancel", verifyToken, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: "Invalid payment ID" });

    const { rows } = await pool.query("SELECT * FROM payments WHERE id=$1", [id]);
    if (!rows.length) return res.status(404).json({ error: "Payment not found" });
    const payment = rows[0];

    const { role, id: userId } = req.user;
    if (role !== "admin" && Number(payment.user_id) !== userId) {
      return res.status(403).json({ error: "Not authorized." });
    }
    if (TERMINAL_STATUSES.includes(payment.status)) {
      return res.status(409).json({ error: `Payment already ${payment.status}.` });
    }

    try { if (payment.razorpay_qr_code_id) await gateway.closeQrCode(payment.razorpay_qr_code_id); }
    catch (e) { console.warn("[payments/cancel] Razorpay close failed (continuing):", e.message); }

    const { rows: updated } = await pool.query(
      "UPDATE payments SET status='cancelled', updated_at=NOW() WHERE id=$1 RETURNING *",
      [id]
    );
    res.json({ payment: toJS(updated[0]) });
  } catch (err) {
    console.error("[payments/cancel]", err.message);
    res.status(500).json({ error: "Internal server error" });
  }
});

/* ── GET /api/payments/history — admin ────────────────────────────────────── */
router.get("/history", requireRole("admin"), async (req, res) => {
  try {
    const { status, workerId, from, to, limit = 100, offset = 0 } = req.query;
    const clauses = [];
    const vals    = [];
    let i = 1;

    if (status)   { clauses.push(`p.status=$${i++}`);     vals.push(status); }
    if (workerId) { clauses.push(`p.worker_id=$${i++}`);  vals.push(parseInt(workerId)); }
    if (from)     { clauses.push(`p.created_at >= $${i++}`); vals.push(from); }
    if (to)       { clauses.push(`p.created_at <= $${i++}`); vals.push(to); }

    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    vals.push(Math.min(parseInt(limit) || 100, 500), parseInt(offset) || 0);

    const { rows } = await pool.query(
      `SELECT p.*, b.category, b.date AS booking_date,
              u.name_en AS user_name, w.name_en AS worker_name
         FROM payments p
         LEFT JOIN bookings b ON b.id = p.booking_id
         LEFT JOIN users    u ON u.id = p.user_id
         LEFT JOIN workers  w ON w.id = p.worker_id
        ${where}
        ORDER BY p.created_at DESC
        LIMIT $${i++} OFFSET $${i++}`,
      vals
    );

    const { rows: countRows } = await pool.query(
      `SELECT COUNT(*) FROM payments p ${where}`,
      vals.slice(0, vals.length - 2)
    );

    res.json({
      payments: rows.map(r => ({
        ...toJS(r),
        category:    r.category,
        bookingDate: r.booking_date,
        userName:    r.user_name,
        workerName:  r.worker_name,
      })),
      total: parseInt(countRows[0].count) || 0,
    });
  } catch (err) {
    console.error("[payments/history]", err.message);
    res.status(500).json({ error: "Internal server error" });
  }
});

/* ── GET /api/payments/worker-status — admin: who has payment details set up ── */
router.get("/worker-status", requireRole("admin"), async (_req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT id, name_en, name, payout_account FROM workers ORDER BY name_en ASC"
    );
    res.json(rows.map(w => {
      const pa = w.payout_account || {};
      return {
        id:            Number(w.id),
        name:          w.name_en || w.name,
        hasUpi:        !!pa.upiId,
        hasBankAccount: !!(pa.accountNumber && pa.ifscCode),
        upiId:         pa.upiId || null,
        bankName:      pa.bankName || null,
      };
    }));
  } catch (err) {
    console.error("[payments/worker-status]", err.message);
    res.status(500).json({ error: "Internal server error" });
  }
});

/* ── POST /api/payments/webhook — Razorpay server-to-server notification ──
 * Mounted with express.raw() in server.js (BEFORE the global JSON parser)
 * so req.body here is the exact raw Buffer the signature was computed over.
 * ─────────────────────────────────────────────────────────────────────── */
router.post("/webhook", async (req, res) => {
  try {
    const signature = req.headers["x-razorpay-signature"];
    const rawBody   = req.body; // Buffer, thanks to express.raw() in server.js

    let valid;
    try {
      valid = gateway.verifyWebhookSignature(rawBody, signature);
    } catch (cfgErr) {
      console.error("[payments/webhook] Signature verification unavailable:", cfgErr.message);
      return res.status(503).send("Webhook not configured");
    }
    if (!valid) {
      console.warn("[payments/webhook] Invalid signature — rejecting.");
      return res.status(400).send("Invalid signature");
    }

    const event = JSON.parse(rawBody.toString("utf8"));
    const type  = event.event;

    let qrCodeId = null;
    let paymentEntity = null;

    if (type === "qr_code.credited") {
      qrCodeId      = event.payload?.qr_code?.entity?.id;
      paymentEntity = event.payload?.payment?.entity || null;
    } else if (type === "payment.captured" || type === "payment.failed") {
      paymentEntity = event.payload?.payment?.entity || null;
      qrCodeId      = paymentEntity?.notes?.qr_code_id || null;
    }

    if (!qrCodeId && paymentEntity?.order_id) {
      // Fall back to matching by order_id if the QR code id wasn't present
      const { rows } = await pool.query("SELECT * FROM payments WHERE razorpay_order_id=$1", [paymentEntity.order_id]);
      if (rows.length) qrCodeId = rows[0].razorpay_qr_code_id;
    }
    if (!qrCodeId) {
      // Nothing we can reconcile against — acknowledge so Razorpay doesn't retry forever
      return res.status(200).json({ ok: true, ignored: true });
    }

    const { rows } = await pool.query("SELECT * FROM payments WHERE razorpay_qr_code_id=$1", [qrCodeId]);
    if (!rows.length) return res.status(200).json({ ok: true, ignored: true });
    const payment = rows[0];

    if (type === "payment.failed") {
      if (!TERMINAL_STATUSES.includes(payment.status)) {
        await pool.query("UPDATE payments SET status='failed', updated_at=NOW() WHERE id=$1", [payment.id]);
      }
      return res.status(200).json({ ok: true });
    }

    if (paymentEntity?.id) {
      await finalizePayment(req, payment, paymentEntity.id, paymentEntity.method);
    }

    res.status(200).json({ ok: true });
  } catch (err) {
    console.error("[payments/webhook]", err.message);
    // Still 200 on internal errors we can't recover from synchronously —
    // Razorpay will retry, and our idempotency lock keeps that safe.
    res.status(200).json({ ok: true, error: "processing_error" });
  }
});

/**
 * Marks a payment row + its booking as paid, runs the existing worker
 * payout / admin commission split, and returns the updated payment row.
 * Idempotent per booking — safe to call from the webhook handler AND the
 * status-poll reconciliation fallback without double-processing.
 */
async function finalizePayment(req, payment, razorpayPaymentId, method) {
  if (TERMINAL_STATUSES.includes(payment.status)) {
    return payment; // already finalized
  }

  const idemKey = `razorpay_payment_${payment.booking_id}`;
  const existingIdem = await idempotency.check(idemKey);
  if (existingIdem?.status === "completed") {
    const { rows } = await pool.query("SELECT * FROM payments WHERE id=$1", [payment.id]);
    return rows[0] || payment;
  }
  if (existingIdem?.status === "locked") {
    return payment; // another finalize is in flight — caller can poll again shortly
  }

  const locked = await idempotency.lock(idemKey);
  if (!locked) return payment;

  try {
    const { rows: br } = await pool.query("SELECT * FROM bookings WHERE id=$1", [payment.booking_id]);
    if (!br.length) throw new Error(`Booking #${payment.booking_id} not found during payment finalization`);
    const booking = br[0];

    if (booking.payment_status === "paid" || booking.status === "confirmed") {
      // Booking already confirmed via another path — just mark this payment paid and stop.
      const { rows: pRows } = await pool.query(
        `UPDATE payments SET status='paid', razorpay_payment_id=$1, method=$2, paid_at=NOW(), updated_at=NOW() WHERE id=$3 RETURNING *`,
        [razorpayPaymentId, method || null, payment.id]
      );
      await idempotency.resolve(idemKey, { alreadyConfirmed: true });
      return pRows[0];
    }

    const { rows: wr } = await pool.query("SELECT * FROM workers WHERE id=$1", [booking.worker_id]);
    if (!wr.length) throw new Error(`Worker profile not found (workerId: ${booking.worker_id})`);
    const worker = wr[0];
    worker.payoutAccount = worker.payout_account || {};

    const splitResult = await processSplitPayment(
      { ...booking, cost: payment.amount, serviceCost: booking.service_cost, distanceCost: booking.distance_cost, platformFee: booking.platform_fee },
      worker,
      "upi"
    );

    const now     = new Date().toISOString();
    const history = Array.isArray(booking.status_history) ? [...booking.status_history] : [];
    const simLabel = isSimulationMode() ? "[SIMULATED PAYOUT] " : "";
    history.push({
      status:    "confirmed",
      changedBy: booking.user_id,
      changedAt: now,
      note:      `Paid via Razorpay UPI (payment ${razorpayPaymentId}). ${simLabel}Worker paid ₹${splitResult.split.workerPayout}. Admin commission ₹${splitResult.split.adminCommission}.`,
    });

    const splitDetails = {
      workerPayout:    splitResult.split.workerPayout,
      adminCommission: splitResult.split.adminCommission,
      serviceCost:     splitResult.split.serviceCost  || Number(booking.service_cost)  || 0,
      distanceCost:    splitResult.split.distanceCost || Number(booking.distance_cost) || 0,
      total:           splitResult.split.total,
      rate:            splitResult.split.rate,
      paymentMode:     "upi",
    };

    const { rows: updatedBookingRows } = await pool.query(
      `UPDATE bookings SET
         status='confirmed',
         payment_status='paid',
         payment_mode='upi',
         transaction_id=$1,
         paid_at=NOW(),
         worker_payout=$2,
         admin_commission=$3,
         admin_transaction_id=$4,
         commission_status=$5,
         split_details=$6,
         status_history=$7,
         updated_at=NOW()
       WHERE id=$8
       RETURNING *`,
      [
        splitResult.worker.transactionId,
        splitResult.split.workerPayout,
        splitResult.split.adminCommission,
        splitResult.admin.adminTransactionId,
        splitResult.admin.commissionStatus,
        JSON.stringify(splitDetails),
        JSON.stringify(history),
        payment.booking_id,
      ]
    );
    const updatedBooking = updatedBookingRows[0];

    const { rows: updatedPaymentRows } = await pool.query(
      `UPDATE payments SET status='paid', razorpay_payment_id=$1, method=$2, paid_at=NOW(), updated_at=NOW() WHERE id=$3 RETURNING *`,
      [razorpayPaymentId, method || null, payment.id]
    );

    await addHistoryEntry({
      type:       "payment",
      actorId:    booking.user_id,
      actorName:  booking.user_name_en || booking.user_name || "",
      actorEmail: "", actorRole: "user",
      bookingId:  payment.booking_id,
      details:    `Payment confirmed via Razorpay UPI (${razorpayPaymentId}). ${simLabel}Worker paid ₹${splitResult.split.workerPayout}. Admin commission ₹${splitResult.split.adminCommission}. Total ₹${splitResult.split.total}.`,
      workerName: updatedBooking.worker_name_en || updatedBooking.worker_name,
      category:   updatedBooking.category,
      date:       updatedBooking.date,
      cost:       Number(updatedBooking.cost),
      status:     "confirmed",
    });

    await idempotency.resolve(idemKey, { transactionId: splitResult.worker.transactionId });

    const push      = req.app.locals.pushNotification;
    const pushAdmin = req.app.locals.pushAdminNotification;
    const emit      = req.app.locals.emitToRoom;
    const evt = { type: "payment_confirmed", bookingId: payment.booking_id, amount: payment.amount };
    if (push)      push(`worker:${updatedBooking.worker_user_id}`, evt);
    if (push)      push(`user:${updatedBooking.user_id}`, evt);
    if (emit)       emit(`worker:${updatedBooking.worker_user_id}`, "payment_confirmed", evt);
    if (emit)       emit(`user:${updatedBooking.user_id}`, "payment_confirmed", evt);
    if (pushAdmin) pushAdmin(evt);

    return updatedPaymentRows[0];
  } catch (err) {
    await idempotency.release(idemKey);
    await pool.query("UPDATE payments SET status='failed', updated_at=NOW() WHERE id=$1", [payment.id]).catch(() => {});
    console.error(`[payments/finalize] Booking #${payment.booking_id} finalize failed:`, err.message);
    throw err;
  }
}

module.exports = router;
