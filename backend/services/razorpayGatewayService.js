/**
 * services/razorpayGatewayService.js
 *
 * Razorpay Payment Gateway integration for COLLECTING customer payments
 * (as opposed to services/paymentService.js, which handles PAYOUTS to
 * workers/admin via the Razorpay Payouts API).
 *
 * Uses two real Razorpay APIs:
 *  - Orders API        (/v1/orders)              — authoritative order record
 *  - UPI QR Code API   (/v1/payments/qr_codes)    — fixed-amount, single-use
 *    scan-to-pay QR code, the same product Razorpay's own merchants use for
 *    in-person/point-of-sale UPI collection.
 *
 * The QR code is what the customer actually scans. The Order is created
 * alongside it purely as the authoritative "amount + receipt" record the
 * rest of the system (admin reports, reconciliation) can rely on — Razorpay
 * does not formally link Orders to QR codes, so we cross-reference them
 * ourselves via `notes` on both objects and our own `payments` table.
 *
 * No simulation/mock mode here by design: this module always calls the real
 * Razorpay API. If RAZORPAY_KEY_ID/KEY_SECRET aren't configured, every call
 * fails loudly with a clear "not configured" error rather than fabricating
 * fake payment data — callers should surface that as a 503 to the client.
 */

"use strict";

const crypto = require("crypto");
const { rzpRequest, KEY_ID, KEY_SECRET, LIVE_MODE } = require("./paymentService");

function assertConfigured() {
  if (!LIVE_MODE) {
    throw new Error(
      "Razorpay is not configured on this server. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to accept real payments."
    );
  }
}

/** Convert a rupee amount to integer paise, guarding against float drift. */
function toPaise(amountRupees) {
  const n = Number(amountRupees);
  if (!isFinite(n) || n <= 0) throw new Error(`Invalid payment amount: ${amountRupees}`);
  return Math.round(n * 100);
}

/**
 * Create a Razorpay Order — the authoritative "this is what's owed" record.
 * Amount is always computed by the CALLER from the backend-locked
 * booking.cost — this function never accepts a client-supplied amount.
 */
async function createOrder({ amountRupees, receipt, notes = {} }) {
  assertConfigured();
  const order = await rzpRequest("POST", "/v1/orders", {
    amount:          toPaise(amountRupees),
    currency:        "INR",
    receipt:         String(receipt).substring(0, 40),
    payment_capture: 1, // auto-capture — funds settle without a separate capture call
    notes,
  });
  return order; // { id, amount, currency, receipt, status, ... }
}

/**
 * Create a fixed-amount, single-use UPI QR code for a specific booking
 * payment. Razorpay renders this as a scannable image (`image_url`) valid
 * until `close_by`. When paid, Razorpay fires the `qr_code.credited`
 * webhook event.
 */
async function createUpiQrCode({ amountRupees, name, description, notes = {}, closeByMinutes = 15 }) {
  assertConfigured();
  const closeBy = Math.floor(Date.now() / 1000) + closeByMinutes * 60;
  const qr = await rzpRequest("POST", "/v1/payments/qr_codes", {
    type:           "upi_qr",
    usage:          "single_use",
    fixed_amount:   true,
    payment_amount: toPaise(amountRupees),
    name:           String(name || "GeoServe Payment").substring(0, 100),
    description:    String(description || "").substring(0, 100),
    close_by:       closeBy,
    notes,
  });
  return qr; // { id, image_url, status, close_by, ... }
}

/** Manually close a QR code (e.g. booking/payment cancelled before it was scanned). */
async function closeQrCode(qrCodeId) {
  assertConfigured();
  return rzpRequest("POST", `/v1/payments/qr_codes/${encodeURIComponent(qrCodeId)}/close`, {});
}

/**
 * Fallback reconciliation: list payments received against a QR code.
 * Used when polling for status in environments where the webhook can't
 * reach this server (e.g. local development without a public URL) — the
 * webhook remains the authoritative, production path.
 */
async function listQrCodePayments(qrCodeId) {
  assertConfigured();
  const result = await rzpRequest("GET", `/v1/payments/qr_codes/${encodeURIComponent(qrCodeId)}/payments`, null);
  return result.items || [];
}

/**
 * Verify the signature Razorpay sends on the webhook request.
 * HMAC-SHA256 over the raw request body, keyed with RAZORPAY_WEBHOOK_SECRET.
 * `rawBody` MUST be the exact raw bytes/string received — parsing and
 * re-stringifying JSON before verifying will produce a different signature.
 */
function verifyWebhookSignature(rawBody, signatureHeader) {
  const secret = (process.env.RAZORPAY_WEBHOOK_SECRET || "").trim();
  if (!secret) throw new Error("RAZORPAY_WEBHOOK_SECRET is not configured.");
  if (!signatureHeader) return false;

  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(String(signatureHeader), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Verify the signature returned by Razorpay Checkout on the client
 * (razorpay_order_id|razorpay_payment_id, HMAC'd with the key secret).
 * Kept for completeness / any future embedded-checkout use — the QR flow
 * itself is verified via webhook + server-side reconciliation instead,
 * since a QR payment has no client-side callback to sign.
 */
function verifyPaymentSignature({ orderId, paymentId, signature }) {
  if (!KEY_SECRET) throw new Error("Razorpay is not configured.");
  const expected = crypto.createHmac("sha256", KEY_SECRET).update(`${orderId}|${paymentId}`).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(String(signature || ""), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

module.exports = {
  createOrder,
  createUpiQrCode,
  closeQrCode,
  listQrCodePayments,
  verifyWebhookSignature,
  verifyPaymentSignature,
  isConfigured: () => LIVE_MODE,
};
