/**
 * routes/cancellations.js — GeoServe mutual booking-cancellation workflow
 *
 * Once a worker has accepted a booking, neither party may cancel it
 * directly. Instead:
 *   1. Either party POSTs a cancellation request (reason required).
 *   2. The other party PATCHes /:id/respond with approve|reject.
 *      - approve  → booking.status becomes 'cancelled'
 *      - reject   → booking stays exactly as it was
 *   3. Every request/response is persisted (status: pending/approved/rejected)
 *      so a full cancellation history is always available per booking.
 *
 * Real-time: both the request and the resolution are pushed to the other
 * party over Socket.IO (room `${role}:${userId}`, same convention the
 * existing SSE hub uses) so the UI updates instantly without polling.
 */

"use strict";

const express = require("express");
const router  = express.Router();
const pool    = require("../db/pool");
const { verifyToken }      = require("../middleware/auth");
const { addHistoryEntry }  = require("../services/historyService");

const CANCELLABLE_STATUSES = ["accepted", "in_progress"];

function toJS(r) {
  return {
    id:               Number(r.id),
    bookingId:        Number(r.booking_id),
    requestedById:    Number(r.requested_by_id),
    requestedByRole:  r.requested_by_role,
    targetId:         Number(r.target_id),
    targetRole:       r.target_role,
    reason:           r.reason || "",
    status:           r.status,
    resolutionNote:   r.resolution_note || "",
    resolvedBy:       r.resolved_by ? Number(r.resolved_by) : null,
    createdAt:        r.created_at,
    resolvedAt:       r.resolved_at,
  };
}

async function notifyParty(req, role, userId, event, payload) {
  const push = req.app.locals.pushNotification;
  const emit = req.app.locals.emitToRoom;
  const room = `${role}:${userId}`;
  if (emit) emit(room, event, payload);
  // Also surface on the existing SSE/notification badge system so it shows
  // up consistently with every other real-time event in the app.
  if (push) push(room, { type: event, ...payload });
}

/* ── POST /api/cancellations — create a cancellation request ─────────────── */
router.post("/", verifyToken, async (req, res) => {
  try {
    const { role, id: userId } = req.user;
    if (!["user", "worker"].includes(role)) {
      return res.status(403).json({ error: "Only users or workers can request a cancellation." });
    }

    const bookingId = parseInt(req.body.bookingId);
    const reason    = String(req.body.reason || "").trim().slice(0, 300);
    if (isNaN(bookingId)) return res.status(400).json({ error: "bookingId is required" });
    if (!reason) return res.status(400).json({ error: "A reason for cancellation is required." });

    const { rows: br } = await pool.query("SELECT * FROM bookings WHERE id=$1", [bookingId]);
    if (!br.length) return res.status(404).json({ error: "Booking not found" });
    const booking = br[0];

    if (!CANCELLABLE_STATUSES.includes(booking.status)) {
      return res.status(400).json({
        error: `A cancellation request can only be made for an accepted or in-progress booking (current status: '${booking.status}').`,
      });
    }

    // Ownership + determine the other party
    let targetId, targetRole;
    if (role === "user") {
      if (Number(booking.user_id) !== userId) {
        return res.status(403).json({ error: "You can only request cancellation on your own bookings." });
      }
      if (!booking.worker_user_id) {
        return res.status(400).json({ error: "This booking has no linked worker account to notify." });
      }
      targetId   = Number(booking.worker_user_id);
      targetRole = "worker";
    } else {
      if (Number(booking.worker_user_id) !== userId) {
        return res.status(403).json({ error: "You can only request cancellation on your own bookings." });
      }
      targetId   = Number(booking.user_id);
      targetRole = "user";
    }

    const id  = Date.now();
    const now = new Date().toISOString();

    let created;
    try {
      const { rows } = await pool.query(
        `INSERT INTO cancellation_requests(
           id, booking_id, requested_by_id, requested_by_role,
           target_id, target_role, reason, status, created_at
         ) VALUES($1,$2,$3,$4,$5,$6,$7,'pending',NOW())
         RETURNING *`,
        [id, bookingId, userId, role, targetId, targetRole, reason]
      );
      created = rows[0];
    } catch (err) {
      // Unique partial index violation — a pending request already exists
      if (err.code === "23505") {
        return res.status(409).json({ error: "A cancellation request is already pending for this booking." });
      }
      throw err;
    }

    await pool.query("UPDATE bookings SET cancellation_status='pending', updated_at=NOW() WHERE id=$1", [bookingId]);

    await addHistoryEntry({
      type:       "cancellation_requested",
      actorId:    userId,
      actorName:  req.user.name,
      actorEmail: req.user.email,
      actorRole:  role,
      bookingId,
      details:    `${role === "user" ? "Customer" : "Worker"} requested cancellation: "${reason}"`,
      workerName: booking.worker_name_en || booking.worker_name,
      category:   booking.category,
      date:       booking.date,
      cost:       Number(booking.cost),
      status:     booking.status,
    });

    const request = toJS(created);
    await notifyParty(req, targetRole, targetId, "cancellation_requested", { bookingId, request });

    res.status(201).json({ message: "Cancellation request sent. Waiting for the other party to respond.", request });
  } catch (err) {
    console.error("[cancellations/post]", err.message);
    res.status(500).json({ error: "Internal server error" });
  }
});

/* ── PATCH /api/cancellations/:id/respond — approve or reject ────────────── */
router.patch("/:id/respond", verifyToken, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: "Invalid request ID" });

    const { action, note } = req.body;
    if (!["approve", "reject"].includes(action)) {
      return res.status(400).json({ error: "action must be 'approve' or 'reject'" });
    }

    const { rows: cr } = await pool.query("SELECT * FROM cancellation_requests WHERE id=$1", [id]);
    if (!cr.length) return res.status(404).json({ error: "Cancellation request not found" });
    const request = cr[0];

    if (request.status !== "pending") {
      return res.status(409).json({ error: `This request has already been ${request.status}.` });
    }

    const { role, id: userId } = req.user;
    const isAdmin  = role === "admin";
    const isTarget = Number(request.target_id) === userId && role === request.target_role;
    if (!isAdmin && !isTarget) {
      return res.status(403).json({ error: "Only the party the request was sent to can respond to it." });
    }

    const { rows: br } = await pool.query("SELECT * FROM bookings WHERE id=$1", [request.booking_id]);
    if (!br.length) return res.status(404).json({ error: "Booking not found" });
    const booking = br[0];

    const resolutionNote = String(note || "").trim().slice(0, 300);
    const newReqStatus   = action === "approve" ? "approved" : "rejected";

    const { rows: updatedReqRows } = await pool.query(
      `UPDATE cancellation_requests
         SET status=$1, resolution_note=$2, resolved_by=$3, resolved_at=NOW()
       WHERE id=$4 RETURNING *`,
      [newReqStatus, resolutionNote, userId, id]
    );
    const updatedRequest = toJS(updatedReqRows[0]);

    // Booking always clears its "pending cancellation" flag once resolved.
    let updatedBooking = booking;
    if (action === "approve") {
      const history = Array.isArray(booking.status_history) ? [...booking.status_history] : [];
      history.push({
        status:    "cancelled",
        changedBy: userId,
        changedAt: new Date().toISOString(),
        note:      `Cancellation approved by ${request.target_role}${resolutionNote ? `: ${resolutionNote}` : ""}`,
      });
      const { rows } = await pool.query(
        `UPDATE bookings SET status='cancelled', cancellation_status='none', status_history=$1, updated_at=NOW()
         WHERE id=$2 RETURNING *`,
        [JSON.stringify(history), request.booking_id]
      );
      updatedBooking = rows[0];
    } else {
      const { rows } = await pool.query(
        `UPDATE bookings SET cancellation_status='none', updated_at=NOW() WHERE id=$1 RETURNING *`,
        [request.booking_id]
      );
      updatedBooking = rows[0];
    }

    await addHistoryEntry({
      type:       "cancellation_resolved",
      actorId:    userId,
      actorName:  req.user.name,
      actorEmail: req.user.email,
      actorRole:  role,
      bookingId:  request.booking_id,
      details:    action === "approve"
        ? `Cancellation approved — booking cancelled.${resolutionNote ? ` Note: ${resolutionNote}` : ""}`
        : `Cancellation request rejected — booking remains active.${resolutionNote ? ` Note: ${resolutionNote}` : ""}`,
      workerName: updatedBooking.worker_name_en || updatedBooking.worker_name,
      category:   updatedBooking.category,
      date:       updatedBooking.date,
      cost:       Number(updatedBooking.cost),
      status:     updatedBooking.status,
    });

    // Notify the original requester of the outcome
    await notifyParty(req, request.requested_by_role, Number(request.requested_by_id), "cancellation_resolved", {
      bookingId: request.booking_id,
      action,
      request: updatedRequest,
    });

    res.json({
      message: action === "approve"
        ? "Cancellation approved. The booking has been cancelled."
        : "Cancellation request rejected. The booking remains active.",
      request: updatedRequest,
      bookingStatus: updatedBooking.status,
    });
  } catch (err) {
    console.error("[cancellations/respond]", err.message);
    res.status(500).json({ error: "Internal server error" });
  }
});

/* ── GET /api/cancellations/booking/:bookingId — full history ────────────── */
router.get("/booking/:bookingId", verifyToken, async (req, res) => {
  try {
    const bookingId = parseInt(req.params.bookingId);
    if (isNaN(bookingId)) return res.status(400).json({ error: "Invalid booking ID" });

    const { rows: br } = await pool.query("SELECT user_id, worker_user_id FROM bookings WHERE id=$1", [bookingId]);
    if (!br.length) return res.status(404).json({ error: "Booking not found" });
    const b = br[0];

    const { role, id: userId } = req.user;
    const authorized = role === "admin" || Number(b.user_id) === userId || Number(b.worker_user_id) === userId;
    if (!authorized) return res.status(403).json({ error: "Not authorized to view this booking's cancellation history." });

    const { rows } = await pool.query(
      "SELECT * FROM cancellation_requests WHERE booking_id=$1 ORDER BY created_at DESC",
      [bookingId]
    );
    res.json(rows.map(toJS));
  } catch (err) {
    console.error("[cancellations/history]", err.message);
    res.status(500).json({ error: "Internal server error" });
  }
});

module.exports = router;
