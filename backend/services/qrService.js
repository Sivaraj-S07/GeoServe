/**
 * services/qrService.js
 *
 * Single source of truth for generating & persisting UPI payment QR codes.
 * Used by both the worker payout-account routes and the admin commission
 * payout-account route so every "Payment Method" screen in the app (admin
 * and worker) produces and stores a QR code the same way.
 *
 * The QR is generated server-side (via the `qrcode` package) as a base64
 * PNG data: URL and stored directly on the payout_account JSONB column —
 * no third-party QR-image API is called at payment time, so it keeps
 * working even if that external service is ever unreachable.
 */

"use strict";

const QRCode = require("qrcode");

/**
 * Builds the standard UPI payment URI.
 *   upi://pay?pa=<upi_id>&pn=<payee_name>&cu=INR
 * (Amount/transaction note are intentionally NOT baked into a *stored*
 * payout QR — a stored QR is a personal "pay me" code, so the amount is
 * always added dynamically at booking-payment time via BookingCard's
 * deep-link buttons, never fixed into the saved QR itself.)
 */
function buildUpiUri(upiId, payeeName) {
  const params = new URLSearchParams({
    pa: upiId,
    pn: payeeName || "GeoServe",
    cu: "INR",
  });
  return `upi://pay?${params.toString()}`;
}

/**
 * (Re)generates a QR code for a payout_account object and attaches it as
 * `qrCode` (base64 data: URL) + `qrGeneratedAt` (ISO timestamp).
 * Mutates and returns the same object so callers can `await` inline before
 * persisting it. Non-fatal on failure — never blocks a save.
 */
async function attachQrCode(pa) {
  const upiId     = (pa.upiId || "").trim();
  const payeeName = (pa.accountHolderName || pa.name || "GeoServe Worker").trim();

  try {
    if (upiId) {
      pa.qrCode = await QRCode.toDataURL(buildUpiUri(upiId, payeeName), { width: 320, margin: 1 });
      pa.qrGeneratedAt = new Date().toISOString();
    } else if (pa.accountNumber && pa.ifscCode) {
      // No UPI ID yet — informational QR with bank details for a manual
      // NEFT/IMPS transfer. Not a scan-to-pay UPI code (those require a VPA).
      const info = `Bank Transfer\nAccount Holder: ${payeeName}\nBank: ${pa.bankName || ""}\nAccount No: ${pa.accountNumber}\nIFSC: ${pa.ifscCode}`;
      pa.qrCode = await QRCode.toDataURL(info, { width: 320, margin: 1 });
      pa.qrGeneratedAt = new Date().toISOString();
    } else {
      pa.qrCode = null;
      pa.qrGeneratedAt = null;
    }
  } catch (err) {
    console.error("[QR] generation failed:", err.message);
    // Keep whatever QR was previously stored rather than blocking the save.
  }
  return pa;
}

module.exports = { attachQrCode, buildUpiUri };
