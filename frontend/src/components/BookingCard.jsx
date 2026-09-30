import { useState, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import Icon, { CategoryChip } from "./Icon";
import { RatingSubmitForm } from "./StarRating";
import { getLocalizedName } from "../utils/localizedName";
import { RequestCancellationModal, PendingCancellationBanner } from "./CancellationModal";
import { useSocketEvents } from "../hooks/useSocketEvents";
import * as api from "../api";

/* ─── Status config ─────────────────────────────────────────────────────── */
const STATUS_COLORS = {
  pending:     { color:"var(--amber)",  bg:"var(--amber-bg)",  border:"var(--amber-border)",  icon:"clock"        },
  accepted:    { color:"var(--blue)",   bg:"var(--blue-bg)",   border:"var(--blue-border)",   icon:"check-circle" },
  in_progress: { color:"var(--purple)", bg:"var(--purple-bg)", border:"var(--purple-border)", icon:"trending-up"  },
  completed:   { color:"var(--green)",  bg:"var(--green-bg)",  border:"var(--green-border)",  icon:"check-circle" },
  confirmed:   { color:"var(--green)",  bg:"var(--green-bg)",  border:"var(--green-border)",  icon:"check-circle" },
  rejected:    { color:"var(--red)",    bg:"var(--red-bg)",    border:"var(--red-border)",    icon:"x-circle"     },
  cancelled:   { color:"var(--red)",    bg:"var(--red-bg)",    border:"var(--red-border)",    icon:"x-circle"     },
};

function getStatusMeta(status, t) {
  const labels = {
    pending:     t("bookingCard.pending"),
    accepted:    t("bookingCard.accepted"),
    in_progress: t("bookingCard.inProgress"),
    completed:   t("bookingCard.completed"),
    confirmed:   t("bookingCard.confirmed"),
    rejected:    t("bookingCard.rejected"),
    cancelled:   "Cancelled",
  };
  return { ...(STATUS_COLORS[status] || STATUS_COLORS.pending), label: labels[status] || status };
}

/* ─── Payment Method Selection Modal (shown when user clicks Complete) ───── */
function PaymentMethodModal({ booking, workerProfile, onConfirm, onCancel, busy }) {
  const { t, i18n } = useTranslation();
  const [payMode, setPayMode] = useState(null); // null | "upi" | "cash"
  const amount = booking.cost || 0;
  const workerDisplayName = getLocalizedName(
    { name: booking.workerName, nameEn: booking.workerNameEn },
    i18n.language
  ) || "the worker";

  return (
    <div style={{
      position:"fixed", inset:0, background:"rgba(0,0,0,.55)", zIndex:9999,
      display:"flex", alignItems:"center", justifyContent:"center", padding:"16px",
    }}>
      <div style={{
        background:"var(--surface)", borderRadius:20, padding:0, width:"100%", maxWidth:460,
        boxShadow:"0 24px 64px rgba(0,0,0,.25)", overflow:"hidden", animation:"fadeInUp .2s ease",
      }}>
        {/* Header */}
        <div style={{ background:"linear-gradient(135deg,#2563eb,#3b82f6)", padding:"24px 24px 20px", color:"white" }}>
          <div style={{ display:"flex", alignItems:"center", gap:14 }}>
            <div style={{ width:48, height:48, borderRadius:14, background:"rgba(255,255,255,.2)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:24 }}>💳</div>
            <div>
              <div style={{ fontWeight:800, fontSize:18 }}>Select Payment Method</div>
              <div style={{ fontSize:13, color:"rgba(255,255,255,.75)", marginTop:2 }}>Choose how you'd like to pay</div>
            </div>
            <div style={{ marginLeft:"auto", textAlign:"right" }}>
              <div style={{ fontSize:26, fontWeight:900 }}>₹{amount.toLocaleString()}</div>
              <div style={{ fontSize:11, color:"rgba(255,255,255,.65)" }}>Total Amount</div>
            </div>
          </div>
        </div>

        <div style={{ padding:"20px 24px" }}>
          {/* Payment options */}
          {payMode === null && (
            <>
              <p style={{ fontSize:13, color:"var(--muted)", marginBottom:16, marginTop:0 }}>
                Please complete the payment before marking this job as done.
              </p>
              <div style={{ display:"flex", flexDirection:"column", gap:12, marginBottom:20 }}>
                {/* UPI Option — marks the job complete now; the real Razorpay
                    QR appears next (in-card payment screen), where the
                    backend-locked amount (incl. any extra-time charge) is final. */}
                <button
                  disabled={busy}
                  onClick={() => onConfirm("upi")}
                  style={{
                    padding:"16px 18px", borderRadius:14, border:"2px solid var(--border)",
                    background:"var(--bg)", cursor:busy ? "not-allowed" : "pointer", fontFamily:"inherit",
                    display:"flex", alignItems:"center", gap:14, textAlign:"left",
                    transition:"all .18s", opacity:busy ? 0.7 : 1,
                  }}
                  onMouseEnter={e => { e.currentTarget.style.borderColor="#2563eb"; e.currentTarget.style.background="#eff6ff"; }}
                  onMouseLeave={e => { e.currentTarget.style.borderColor="var(--border)"; e.currentTarget.style.background="var(--bg)"; }}
                >
                  <div style={{ width:44, height:44, borderRadius:12, background:"linear-gradient(135deg,#7c3aed,#a78bfa)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:22, flexShrink:0 }}>📱</div>
                  <div style={{ flex:1 }}>
                    <div style={{ fontWeight:800, fontSize:14, color:"var(--text)", marginBottom:2 }}>UPI Payment</div>
                    <div style={{ fontSize:12, color:"var(--muted)" }}>Pay via Razorpay — scan the QR that appears next</div>
                  </div>
                  <Icon name="chevron-right" size={16} color="var(--muted)" />
                </button>

                {/* Cash Option */}
                <button
                  onClick={() => setPayMode("cash")}
                  style={{
                    padding:"16px 18px", borderRadius:14, border:"2px solid var(--border)",
                    background:"var(--bg)", cursor:"pointer", fontFamily:"inherit",
                    display:"flex", alignItems:"center", gap:14, textAlign:"left",
                    transition:"all .18s",
                  }}
                  onMouseEnter={e => { e.currentTarget.style.borderColor="#16a34a"; e.currentTarget.style.background="#f0fdf4"; }}
                  onMouseLeave={e => { e.currentTarget.style.borderColor="var(--border)"; e.currentTarget.style.background="var(--bg)"; }}
                >
                  <div style={{ width:44, height:44, borderRadius:12, background:"linear-gradient(135deg,#16a34a,#22c55e)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:22, flexShrink:0 }}>💵</div>
                  <div style={{ flex:1 }}>
                    <div style={{ fontWeight:800, fontSize:14, color:"var(--text)", marginBottom:2 }}>Cash Payment</div>
                    <div style={{ fontSize:12, color:"var(--muted)" }}>Pay directly in cash to the worker</div>
                  </div>
                  <Icon name="chevron-right" size={16} color="var(--muted)" />
                </button>
              </div>

              <button
                onClick={onCancel}
                style={{ width:"100%", padding:"12px", borderRadius:10, border:"1.5px solid var(--border)", background:"var(--surface)", color:"var(--muted)", fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:"inherit" }}
              >
                Cancel — Continue Working
              </button>
            </>
          )}

          {/* Cash sub-screen */}
          {payMode === "cash" && (
            <>
              <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:18 }}>
                <button onClick={() => setPayMode(null)} style={{ background:"none", border:"1px solid var(--border)", borderRadius:8, padding:"6px 12px", cursor:"pointer", fontSize:12, color:"var(--muted)", fontFamily:"inherit" }}>← Back</button>
                <span style={{ fontWeight:700, fontSize:15, color:"var(--text)" }}>Cash Payment</span>
              </div>
              <div style={{ background:"var(--bg)", borderRadius:14, padding:"24px 20px", border:"1.5px solid #bbf7d0", textAlign:"center", marginBottom:16 }}>
                <div style={{ fontSize:52, marginBottom:12 }}>💵</div>
                <div style={{ fontSize:28, fontWeight:900, color:"var(--text)", marginBottom:6 }}>₹{amount.toLocaleString()}</div>
                <div style={{ fontSize:13, color:"var(--muted)" }}>Pay this amount in cash to <strong>{workerDisplayName}</strong></div>
                <div style={{ marginTop:12, fontSize:12, color:"#15803d", background:"#f0fdf4", border:"1px solid #bbf7d0", borderRadius:8, padding:"8px 12px" }}>
                  Hand over the cash and then click the button below to mark the job as complete.
                </div>
              </div>
              <button
                disabled={busy}
                onClick={() => onConfirm("cash")}
                style={{ width:"100%", padding:"14px", background:busy ? "#86efac" : "linear-gradient(135deg,#16a34a,#22c55e)", color:"white", border:"none", borderRadius:12, fontWeight:800, fontSize:14, cursor:busy ? "not-allowed" : "pointer", fontFamily:"inherit", display:"flex", alignItems:"center", justifyContent:"center", gap:8, boxShadow:busy ? "none" : "0 6px 20px rgba(22,163,74,.4)", marginBottom:10 }}
              >
                {busy ? "Processing..." : "✅ Cash Paid — Mark as Complete"}
              </button>
              <button onClick={onCancel} style={{ width:"100%", padding:"10px", borderRadius:10, border:"1.5px solid var(--border)", background:"var(--surface)", color:"var(--muted)", fontSize:12, fontWeight:600, cursor:"pointer", fontFamily:"inherit" }}>
                Cancel
              </button>
            </>
          )}
        </div>
      </div>
      <style>{`@keyframes fadeInUp { from{opacity:0;transform:translateY(16px)} to{opacity:1;transform:translateY(0)} }`}</style>
    </div>
  );
}

/* ─── Payment Screen (shown after booking is marked completed by user) ──── */
/**
 * RazorpayScanAndPay — real Razorpay UPI QR payment for a booking.
 *
 * On mount, creates a Razorpay order + fixed-amount UPI QR for this booking
 * (amount is entirely backend-computed — nothing here can change it), shows
 * the QR for the customer to scan, and polls the backend for verified
 * payment status until Razorpay confirms it (via webhook, reconciled
 * server-side). Once paid, calls onPaid() so the parent can refresh.
 */
function RazorpayScanAndPay({ booking, workerName, onPaid, onToast }) {
  const [payment, setPayment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState("");
  const pollRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true); setError("");
      try {
        const res = await api.createRazorpayPayment(booking.id);
        if (!cancelled) setPayment(res.payment);
      } catch (e) {
        if (!cancelled) setError(e.message || "Failed to start the payment. Please try again.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booking.id]);

  const pending = !!payment && !["paid","failed","cancelled","expired"].includes(payment.status);

  // Fast path: the backend already emits "payment_confirmed" over Socket.IO
  // the moment the Razorpay webhook is verified (routes/payments.js). This
  // usually resolves the screen well before the fallback poll below would.
  useSocketEvents(["payment_confirmed"], (_type, evt) => {
    if (!pending || Number(evt?.bookingId) !== Number(booking.id)) return;
    api.getRazorpayPaymentStatus(booking.id).then((res) => {
      if (res.payment?.status === "paid") {
        clearInterval(pollRef.current);
        setPayment(res.payment);
        onToast && onToast("Payment received — booking confirmed!", "success");
        onPaid && onPaid(res.payment);
      }
    }).catch(() => {});
  }, pending);

  useEffect(() => {
    if (!pending) return undefined;
    // Safety net only — the socket event above resolves this in the normal
    // case. Slowed from 3s to 10s since it's now a fallback, not the
    // primary sync path.
    pollRef.current = setInterval(async () => {
      try {
        const res = await api.getRazorpayPaymentStatus(booking.id);
        if (res.payment) {
          setPayment(res.payment);
          if (res.payment.status === "paid") {
            clearInterval(pollRef.current);
            onToast && onToast("Payment received — booking confirmed!", "success");
            onPaid && onPaid(res.payment);
          }
        }
      } catch { /* transient poll errors — keep trying silently */ }
    }, 10000);
    return () => clearInterval(pollRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payment?.id, payment?.status, booking.id]);

  const retry = () => {
    setPayment(null);
    setError("");
    setLoading(true);
    api.createRazorpayPayment(booking.id)
      .then(res => setPayment(res.payment))
      .catch(e => setError(e.message || "Failed to start the payment."))
      .finally(() => setLoading(false));
  };

  if (loading) {
    return (
      <div style={{ textAlign:"center", padding:"36px 12px" }}>
        <div style={{ width:36, height:36, margin:"0 auto 14px", border:"3px solid var(--border)", borderTopColor:"#2563eb", borderRadius:"50%", animation:"rzpspin .7s linear infinite" }} />
        <div style={{ fontSize:13, color:"var(--muted)", fontWeight:600 }}>Setting up secure Razorpay payment…</div>
        <style>{`@keyframes rzpspin{to{transform:rotate(360deg)}}`}</style>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ textAlign:"center", padding:"24px 12px", background:"#fef2f2", border:"1.5px solid #fecaca", borderRadius:12 }}>
        <div style={{ fontSize:28, marginBottom:8 }}>⚠️</div>
        <div style={{ fontWeight:700, fontSize:13, color:"#991b1b", marginBottom:12 }}>{error}</div>
        <button onClick={retry} style={{ padding:"10px 20px", borderRadius:10, border:"none", background:"linear-gradient(135deg,#dc2626,#ef4444)", color:"white", fontWeight:700, fontSize:13, cursor:"pointer", fontFamily:"inherit" }}>
          Try Again
        </button>
      </div>
    );
  }

  if (!payment) return null;

  if (payment.status === "paid") {
    return (
      <div style={{ textAlign:"center", padding:"32px 12px", background:"var(--green-soft)", border:"2px solid #86efac", borderRadius:14 }}>
        <div style={{ fontSize:44, marginBottom:8 }}>✅</div>
        <div style={{ fontWeight:800, fontSize:16, color:"#064e3b" }}>Payment Successful</div>
        <div style={{ fontSize:13, color:"var(--primary)", marginTop:4 }}>₹{payment.amount.toLocaleString()} received — booking confirmed.</div>
      </div>
    );
  }

  if (["failed","cancelled","expired"].includes(payment.status)) {
    return (
      <div style={{ textAlign:"center", padding:"24px 12px", background:"#fef2f2", border:"1.5px solid #fecaca", borderRadius:12 }}>
        <div style={{ fontSize:32, marginBottom:8 }}>✕</div>
        <div style={{ fontWeight:700, fontSize:14, color:"#991b1b", marginBottom:4 }}>
          Payment {payment.status === "expired" ? "Expired" : payment.status === "cancelled" ? "Cancelled" : "Failed"}
        </div>
        <div style={{ fontSize:12, color:"#991b1b", marginBottom:14 }}>The QR code is no longer valid. Generate a new one to try again.</div>
        <button onClick={retry} style={{ padding:"10px 20px", borderRadius:10, border:"none", background:"linear-gradient(135deg,#dc2626,#ef4444)", color:"white", fontWeight:700, fontSize:13, cursor:"pointer", fontFamily:"inherit" }}>
          Generate New QR
        </button>
      </div>
    );
  }

  // created / pending — show the live Razorpay QR
  return (
    <div style={{ background:"var(--surface)", borderRadius:14, padding:"22px", border:"1.5px solid #bfdbfe", textAlign:"center" }}>
      <div style={{ fontSize:12, fontWeight:700, color:"var(--muted)", textTransform:"uppercase", letterSpacing:".05em", marginBottom:4 }}>
        Pay {workerName || "Worker"}
      </div>
      <div style={{ fontSize:30, fontWeight:900, color:"var(--text)", marginBottom:14 }}>
        ₹{payment.amount.toLocaleString()}
        <span style={{ fontSize:11, fontWeight:700, color:"var(--muted)", marginLeft:8, verticalAlign:"middle" }}>(Read-only)</span>
      </div>

      {payment.qrImageUrl && (
        <div style={{ display:"inline-block", padding:14, background:"white", borderRadius:16, boxShadow:"0 4px 20px rgba(0,0,0,.08)", marginBottom:14 }}>
          <img src={payment.qrImageUrl} alt="Razorpay UPI QR code" style={{ width:220, height:220, display:"block" }} />
        </div>
      )}

      <div style={{ fontSize:13, fontWeight:700, color:"var(--text)", marginBottom:6 }}>📱 Scan & Pay with any UPI app</div>
      <div style={{ fontSize:11, color:"var(--muted)", marginBottom:14 }}>Google Pay · PhonePe · Paytm · BHIM · any UPI app</div>

      <div style={{ display:"flex", alignItems:"center", justifyContent:"center", gap:8, fontSize:12, color:"var(--muted)", fontWeight:600 }}>
        <span style={{ width:8, height:8, borderRadius:"50%", background:"#f59e0b", animation:"rzppulse 1.4s ease-in-out infinite" }} />
        Waiting for payment confirmation…
      </div>
      <style>{`@keyframes rzppulse{0%,100%{opacity:.4}50%{opacity:1}}`}</style>

      <div style={{ marginTop:14, fontSize:11, color:"var(--muted)" }}>
        Secured by Razorpay · Verified automatically — no need to refresh
      </div>
    </div>
  );
}

function PaymentScreen({ booking, workerProfile, onUserConfirm, onSubmitPayment, busy, onToast }) {
  const { t } = useTranslation();
  const [payMode, setPayMode] = useState(null);
  const amount = booking.cost || 0;
  const upiId = workerProfile?.upiId || workerProfile?.payoutAccount?.upiId || null;

  // Customer already clicked "I've Paid" for a UPI booking — awaiting the
  // worker's verification before the booking is marked payment-complete.
  if (booking.paymentStatus === "pending_verification") {
    return (
      <div style={{ background:"linear-gradient(135deg,#fffbeb,var(--amber-bg))", border:"2px solid #fde68a", borderRadius:16, padding:"22px", marginBottom:16, textAlign:"center" }}>
        <div style={{ fontSize:36, marginBottom:8 }}>⏳</div>
        <div style={{ fontWeight:800, fontSize:15, color:"#92400e", marginBottom:4 }}>Payment Submitted — Awaiting Verification</div>
        <div style={{ fontSize:13, color:"#92400e" }}>The worker will confirm they've received your UPI payment shortly.</div>
        {booking.customerPaymentRef && (
          <div style={{ marginTop:10, fontSize:12, color:"#92400e", background:"var(--surface)", border:"1px solid #fde68a", borderRadius:8, padding:"6px 12px", display:"inline-block" }}>
            UPI Ref: {booking.customerPaymentRef}
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ background:"linear-gradient(135deg,#f0fdf4,var(--primary-bg))", border:"2px solid #86efac", borderRadius:16, padding:"20px 22px", marginBottom:16 }}>
      <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:20 }}>
        <div style={{ width:44, height:44, borderRadius:12, background:"linear-gradient(135deg,#2563eb,#3b82f6)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:22, boxShadow:"0 4px 12px rgba(37,99,235,.30)" }}>💰</div>
        <div>
          <div style={{ fontWeight:800, fontSize:16, color:"#064e3b" }}>{t("bookingCard.paymentDue")}</div>
          <div style={{ fontSize:13, color:"var(--primary)" }}>{t("bookingCard.workCompletedProcessPayment")}</div>
        </div>
        <div style={{ marginLeft:"auto", textAlign:"right" }}>
          <div style={{ fontSize:28, fontWeight:900, color:"var(--primary)" }}>₹{amount.toLocaleString()}</div>
          <div style={{ fontSize:11, color:"var(--green-border)", fontWeight:600 }}>{t("bookingCard.totalAmount")}</div>
        </div>
      </div>

      {booking.extraCharge > 0 && (
        <div style={{ fontSize:12, color:"#92400e", background:"#fffbeb", border:"1px solid #fde68a", borderRadius:8, padding:"8px 12px", marginBottom:16 }}>
          Includes extra-time charge: {booking.extraHours.toFixed(2)}h × ₹{booking.hourlyRate}/hr = <strong>₹{booking.extraCharge.toLocaleString()}</strong> · This amount is final and can't be edited.
        </div>
      )}

      {payMode === null && (
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
          <button onClick={() => setPayMode("qr")}
            style={{ padding:"16px 14px", background:"var(--surface)", border:"2px solid var(--border)", borderRadius:14, cursor:"pointer", fontFamily:"inherit", textAlign:"center", transition:"all .2s ease" }}
            onMouseEnter={e => { e.currentTarget.style.borderColor="#2563eb"; e.currentTarget.style.boxShadow="0 4px 16px rgba(79,70,229,.15)"; }}
            onMouseLeave={e => { e.currentTarget.style.borderColor="#e2e8f0"; e.currentTarget.style.boxShadow="none"; }}
          >
            <div style={{ fontSize:28, marginBottom:8 }}>📱</div>
            <div style={{ fontWeight:800, fontSize:14, color:"var(--text)", marginBottom:2 }}>Scan QR & Pay</div>
            <div style={{ fontSize:12, color:"var(--muted)" }}>UPI / QR Code payment</div>
          </button>
          <button onClick={() => setPayMode("cash")}
            style={{ padding:"16px 14px", background:"var(--surface)", border:"2px solid var(--border)", borderRadius:14, cursor:"pointer", fontFamily:"inherit", textAlign:"center", transition:"all .2s ease" }}
            onMouseEnter={e => { e.currentTarget.style.borderColor="var(--primary)"; e.currentTarget.style.boxShadow="0 4px 16px rgba(37,99,235,.15)"; }}
            onMouseLeave={e => { e.currentTarget.style.borderColor="#e2e8f0"; e.currentTarget.style.boxShadow="none"; }}
          >
            <div style={{ fontSize:28, marginBottom:8 }}>💵</div>
            <div style={{ fontWeight:800, fontSize:14, color:"var(--text)", marginBottom:2 }}>Pay Cash</div>
            <div style={{ fontSize:12, color:"var(--muted)" }}>Give cash directly</div>
          </button>
        </div>
      )}

      {payMode === "qr" && (
        <div>
          <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:16 }}>
            <button onClick={() => setPayMode(null)} style={{ background:"none", border:"1px solid #e2e8f0", borderRadius:8, padding:"6px 12px", cursor:"pointer", fontSize:12, color:"var(--muted)", fontFamily:"inherit" }}>← Back</button>
            <span style={{ fontWeight:700, fontSize:14, color:"var(--text)" }}>UPI Payment via Razorpay</span>
          </div>
          <RazorpayScanAndPay
            booking={booking}
            workerName={workerProfile?.name || "Worker"}
            onToast={onToast}
          />
        </div>
      )}

      {payMode === "cash" && (
        <div>
          <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:16 }}>
            <button onClick={() => setPayMode(null)} style={{ background:"none", border:"1px solid #e2e8f0", borderRadius:8, padding:"6px 12px", cursor:"pointer", fontSize:12, color:"var(--muted)", fontFamily:"inherit" }}>← Back</button>
            <span style={{ fontWeight:700, fontSize:14, color:"var(--text)" }}>Cash Payment</span>
          </div>
          <div style={{ background:"var(--surface)", borderRadius:12, padding:"20px", border:"1px solid #bbf7d0", marginBottom:16 }}>
            <div style={{ textAlign:"center" }}>
              <div style={{ fontSize:48, marginBottom:8 }}>💵</div>
              <div style={{ fontSize:24, fontWeight:900, color:"var(--text)" }}>₹{amount.toLocaleString()}</div>
              <div style={{ fontSize:13, color:"var(--muted)", marginTop:4 }}>Pay this amount in cash to the worker</div>
            </div>
          </div>
          <button disabled={busy} onClick={() => onUserConfirm("cash")}
            style={{ width:"100%", padding:"14px", background:busy ? "var(--green-soft)" : "linear-gradient(135deg,#2563eb,#3b82f6)", color:"white", border:"none", borderRadius:12, fontWeight:800, fontSize:14, cursor:busy ? "not-allowed" : "pointer", fontFamily:"inherit", display:"flex", alignItems:"center", justifyContent:"center", gap:8, boxShadow:busy ? "none" : "0 6px 20px rgba(37,99,235,.4)" }}
          >
            {busy ? t("common.updating") : t("bookingCard.confirm")}
          </button>
        </div>
      )}
    </div>
  );
}

/* ─── Main BookingCard ──────────────────────────────────────────────────── */
export default function BookingCard({
  booking,
  role,
  onStatusChange,
  onConfirm,
  onSubmitPayment,
  onVerifyPayment,
  onDelete,
  onChat,
  onNavigate,
  workerProfile,
  categories = [],
  onRated,
  onToast,
  onRequestCancellation,
  onRespondCancellation,
  onWorkerCompleteJob,
}) {
  const { t, i18n } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const sm = getStatusMeta(booking.status, t);

  // Bilingual display name for the *other* party on this booking — built
  // from the bilingual name snapshot captured when the booking was created
  // (falls back to the legacy single-language snapshot for older bookings).
  const otherPartyDisplayName = role === "worker"
    ? getLocalizedName({ name: booking.userName,   nameEn: booking.userNameEn   }, i18n.language)
    : getLocalizedName({ name: booking.workerName, nameEn: booking.workerNameEn }, i18n.language);

  const act = async (fn) => {
    setBusy(true);
    try { await fn(); } finally { setBusy(false); }
  };

  const fmtDate = (d) => {
    try { return new Date(d).toLocaleDateString("en-IN", { day:"numeric", month:"short", year:"numeric" }); }
    catch { return d; }
  };

  const handleStartWork = () => act(() => onStatusChange(booking.id, "in_progress"));

  // Called when user selects a payment method in the modal.
  // Cash confirms immediately (money already handed over in person); UPI
  // only submits the payment claim — the worker must verify receipt before
  // the booking is marked payment-complete (see onSubmitPayment).
  const handlePaymentConfirm = async (paymentMode) => {
    await act(async () => {
      // Mark booking as completed — this stops the timer, locks in any
      // automatic extra-time charge, and (for UPI) is a prerequisite for
      // creating a Razorpay order/QR, which only ever happens once a
      // booking's final amount is locked.
      await onStatusChange(booking.id, "completed", `payment_mode:${paymentMode}`);
      if (paymentMode === "cash" && onConfirm) {
        // Cash is handed over in person — confirm immediately.
        await onConfirm(booking.id, "cash");
      }
      // UPI: nothing further here. The in-card payment screen (rendered once
      // booking.status === "completed") creates the real Razorpay order + QR
      // and the booking is only marked paid once Razorpay verifies the
      // payment via webhook — no client-side "I've paid" step anymore.
    });
    setShowPaymentModal(false);
  };

  // Payment confirm for bookings already in "completed" state (payment screen inside card)
  const handleInCardConfirm = (paymentMode, customerPaymentRef) => act(() => onConfirm && onConfirm(booking.id, paymentMode, customerPaymentRef));
  const handleInCardSubmitPayment = (customerPaymentRef) => act(async () => {
    if (onSubmitPayment) await onSubmitPayment(booking.id, customerPaymentRef);
  });

  // Only show the in-card payment screen when booking is already in "completed" state (user role)
  const showPaymentScreen = role === "user" && booking.status === "completed";

  const handleRequestCancellation = (reason) =>
    act(async () => {
      await onRequestCancellation(booking.id, reason);
      setShowCancelModal(false);
    });

  const handleRespondCancellation = (action, note) =>
    act(() => onRespondCancellation(booking.pendingCancellation.id, action, note));

  const handleWorkerCompleteJob = () =>
    act(() => onWorkerCompleteJob(booking.id));

  const pc = booking.pendingCancellation;
  const isCancellationTarget = pc && pc.targetRole === role;

  return (
    <>
      {/* Payment method selection modal (shown when user clicks Complete on in_progress booking) */}
      {showPaymentModal && (
        <PaymentMethodModal
          booking={booking}
          workerProfile={workerProfile}
          busy={busy}
          onConfirm={handlePaymentConfirm}
          onCancel={() => setShowPaymentModal(false)}
        />
      )}

      {/* Request-cancellation modal */}
      {showCancelModal && (
        <RequestCancellationModal
          booking={booking}
          otherPartyName={otherPartyDisplayName}
          busy={busy}
          onSubmit={handleRequestCancellation}
          onCancel={() => setShowCancelModal(false)}
        />
      )}

      <div
        className="card"
        style={{
          padding:0, marginBottom:16, overflow:"hidden",
          border:`1.5px solid ${sm.border}`,
          borderLeft:`4px solid ${sm.color}`,
          transition:"box-shadow .2s, transform .2s",
          borderRadius:14,
        }}
        onMouseEnter={e => { e.currentTarget.style.boxShadow="0 8px 32px rgba(0,0,0,.1)"; e.currentTarget.style.transform="translateY(-1px)"; }}
        onMouseLeave={e => { e.currentTarget.style.boxShadow=""; e.currentTarget.style.transform=""; }}
      >
        {/* ── Card Header ── */}
        <div style={{ padding:"16px 20px", borderBottom:`1px solid ${sm.border}` }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", flexWrap:"wrap", gap:8 }}>
            <div>
              <div style={{ fontFamily:"'Inter',sans-serif", fontWeight:700, fontSize:15, color:"var(--text)", marginBottom:3 }}>
                {otherPartyDisplayName}
              </div>
              <div style={{ display:"flex", gap:8, flexWrap:"wrap", alignItems:"center" }}>
                <span style={{ fontSize:12, color:"var(--muted)", display:"flex", alignItems:"center", gap:4 }}>
                  <Icon name="calendar" size={11} color="var(--muted)" /> {fmtDate(booking.date)}
                </span>
                {booking.category && (
                  <CategoryChip
                    name={booking.category}
                    icon={categories.find(c => c.name === booking.category)?.icon}
                    size={11}
                    bg="#eff6ff" border="#bfdbfe" color="#1d4ed8"
                  />
                )}
                {booking.duration > 0 && (
                  <span style={{ background:"#f5f3ff", border:"1px solid #ddd6fe", color:"#7c3aed", fontSize:11, fontWeight:700, padding:"2px 8px", borderRadius:20 }}>
                    ⏱ {booking.duration}h
                  </span>
                )}
              </div>
            </div>
            <div style={{ display:"flex", flexDirection:"column", alignItems:"flex-end", gap:6 }}>
              <span style={{ background:sm.bg, border:`1px solid ${sm.border}`, color:sm.color, fontSize:11, fontWeight:700, padding:"4px 12px", borderRadius:20, display:"flex", alignItems:"center", gap:5, fontFamily:"'Inter',sans-serif" }}>
                <Icon name={sm.icon} size={11} color={sm.color} /> {sm.label}
              </span>
              {booking.cost > 0 && (
                <div style={{ fontWeight:900, fontSize:18, color:"var(--primary)", fontFamily:"'Inter',sans-serif" }}>
                  ₹{booking.cost.toLocaleString()}
                </div>
              )}
              {booking.distanceCost > 0 && (
                <div style={{ fontSize:11, color:"#92400e", fontWeight:600, background:"#fffbeb", border:"1px solid #fde68a", padding:"2px 8px", borderRadius:20 }}>
                  🚗 +₹{booking.distanceCost} travel
                </div>
              )}
            </div>
          </div>
          {booking.notes && (
            <div style={{ marginTop:10, fontSize:12, color:"var(--muted)", fontStyle:"italic", background:"var(--bg)", padding:"8px 12px", borderRadius:8 }}>
              "{booking.notes.length > 100 ? booking.notes.slice(0, 100) + "…" : booking.notes}"
            </div>
          )}
        </div>

        {/* ── Timer (in_progress only) ── */}
        {booking.status === "in_progress" && (
          <div style={{ padding:"16px 20px 0" }}>
            <WorkTimer
              startedAt={booking.workStartedAt || booking.updatedAt}
              durationHours={booking.duration || 1}
            />
          </div>
        )}

        {/* ── Pending cancellation request banner ── */}
        {pc && ["accepted", "in_progress"].includes(booking.status) && (
          <PendingCancellationBanner
            pendingCancellation={pc}
            isTarget={isCancellationTarget}
            busy={busy}
            onRespond={handleRespondCancellation}
          />
        )}

        {/* ── Worker marked job complete — final amount locked (shown to both) ── */}
        {booking.workerMarkedCompleteAt && booking.status === "in_progress" && (
          <div style={{ margin: "0 20px 16px", padding: "16px 18px", background: "linear-gradient(135deg,#eff6ff,#f0f9ff)", border: "2px solid #bfdbfe", borderRadius: 14 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: booking.extraCharge > 0 ? 10 : 0 }}>
              <span style={{ fontSize: 20 }}>✅</span>
              <div>
                <div style={{ fontWeight: 800, fontSize: 13, color: "#1e40af" }}>
                  {role === "worker" ? "Job Marked Complete — Final Amount Locked" : "Job Completed — Ready for Payment"}
                </div>
                <div style={{ fontSize: 12, color: "#1e40af", marginTop: 2 }}>
                  {role === "user" ? 'Tap "Complete" below to choose a payment method.' : "Waiting for the customer to complete payment."}
                </div>
              </div>
              <div style={{ marginLeft: "auto", textAlign: "right" }}>
                <div style={{ fontSize: 20, fontWeight: 900, color: "#1e40af" }}>₹{Number(booking.cost).toLocaleString()}</div>
              </div>
            </div>
            {booking.extraCharge > 0 && (
              <div style={{ fontSize: 12, color: "#1e40af", background: "var(--surface)", border: "1px solid #bfdbfe", borderRadius: 8, padding: "8px 12px" }}>
                Includes extra-time charge: {booking.extraHours.toFixed(2)}h × ₹{booking.hourlyRate}/hr = <strong>₹{booking.extraCharge.toLocaleString()}</strong>
              </div>
            )}
          </div>
        )}

        {/* ── Payment screen (user, completed state — awaiting confirm) ── */}
        {showPaymentScreen && (
          <div style={{ padding:"16px 20px 0" }}>
            <PaymentScreen
              booking={booking}
              workerProfile={workerProfile}
              busy={busy}
              onToast={onToast}
              onUserConfirm={(mode, ref) => handleInCardConfirm(mode, ref)}
              onSubmitPayment={(ref) => handleInCardSubmitPayment(ref)}
            />
          </div>
        )}

        {/* ── Worker: verify a customer's submitted UPI payment ── */}
        {role === "worker" && booking.paymentStatus === "pending_verification" && (
          <div style={{ margin:"0 20px 16px", padding:"16px 18px", background:"linear-gradient(135deg,#fffbeb,var(--amber-bg))", border:"2px solid #fde68a", borderRadius:14 }}>
            <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:8 }}>
              <div style={{ fontSize:22 }}>💰</div>
              <div>
                <div style={{ fontWeight:800, fontSize:14, color:"#92400e" }}>Customer says they've paid via UPI</div>
                <div style={{ fontSize:12, color:"#92400e" }}>Check your UPI app, then confirm receipt to complete this booking.</div>
              </div>
            </div>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", background:"var(--surface)", borderRadius:10, padding:"10px 14px", marginBottom:12 }}>
              <span style={{ fontSize:13, color:"var(--muted)" }}>Amount</span>
              <span style={{ fontWeight:800, fontSize:16, color:"var(--text)" }}>₹{(booking.cost || 0).toLocaleString()}</span>
            </div>
            {booking.customerPaymentRef && (
              <div style={{ fontSize:12, color:"#92400e", marginBottom:12 }}>UPI Ref: {booking.customerPaymentRef}</div>
            )}
            <button
              disabled={busy}
              onClick={() => act(() => onVerifyPayment && onVerifyPayment(booking.id))}
              style={{ width:"100%", padding:"12px", background:busy ? "#fcd34d" : "linear-gradient(135deg,#16a34a,#22c55e)", color:"white", border:"none", borderRadius:10, fontWeight:800, fontSize:13, cursor:busy ? "not-allowed" : "pointer", fontFamily:"inherit" }}
            >
              {busy ? "Verifying..." : "✅ Confirm Payment Received"}
            </button>
          </div>
        )}

        {/* ── Cost breakdown (confirmed, worker/admin) ── */}
        {booking.status === "confirmed" && ["worker","admin"].includes(role) && booking.splitDetails && (
          <div style={{ margin:"0 20px 0", padding:"12px 16px", background:"#f0fdf4", border:"1px solid #bbf7d0", borderRadius:10 }}>
            <p style={{ margin:"0 0 8px", fontSize:11, fontWeight:800, color:"#15803d", letterSpacing:".04em" }}>PAYMENT BREAKDOWN</p>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:6 }}>
              {[
                ["① Service",  `₹${(booking.serviceCost || 0).toLocaleString()}`],
                booking.distanceCost > 0 ? ["② Distance", `₹${(booking.distanceCost || 0).toLocaleString()}`] : null,
                ["③ Platform", `₹${(booking.adminCommission || 0).toLocaleString()}`],
              ].filter(Boolean).map(([l, v]) => (
                <div key={l} style={{ background:"white", borderRadius:7, padding:"8px 10px", border:"1px solid #d1fae5" }}>
                  <div style={{ fontSize:10, color:"var(--muted)", fontWeight:700 }}>{l}</div>
                  <div style={{ fontSize:14, fontWeight:800, color:"var(--text)" }}>{v}</div>
                </div>
              ))}
            </div>
            <p style={{ margin:"8px 0 0", fontSize:11, color:"#15803d", fontWeight:600 }}>
              Worker received: ₹{(booking.workerPayout || 0).toLocaleString()} · Txn: {booking.transactionId || "—"}
            </p>
          </div>
        )}

        {/* ── Action Buttons ── */}
        <div style={{ padding:"12px 20px 16px", display:"flex", gap:8, flexWrap:"wrap", alignItems:"center" }}>

          {/* WORKER: pending → accept / reject */}
          {role === "worker" && booking.status === "pending" && (
            <>
              <button disabled={busy} onClick={() => act(() => onStatusChange(booking.id, "accepted"))}
                style={{ padding:"8px 18px", borderRadius:9, border:"none", background:"linear-gradient(135deg,#2563eb,#60a5fa)", color:"white", fontSize:12, fontWeight:700, cursor:busy ? "not-allowed" : "pointer", fontFamily:"inherit", display:"flex", alignItems:"center", gap:6, opacity:busy ? 0.7 : 1, boxShadow:"0 3px 10px rgba(37,99,235,.3)" }}>
                <Icon name="check" size={12} color="white" /> {t("bookingCard.accept")}
              </button>
              <button disabled={busy} onClick={() => act(() => onStatusChange(booking.id, "rejected"))}
                style={{ padding:"8px 18px", borderRadius:9, border:"1.5px solid #fecaca", background:"#fef2f2", color:"#dc2626", fontSize:12, fontWeight:700, cursor:busy ? "not-allowed" : "pointer", fontFamily:"inherit", display:"flex", alignItems:"center", gap:6, opacity:busy ? 0.7 : 1 }}>
                <Icon name="x" size={12} color="#dc2626" /> {t("bookingCard.reject")}
              </button>
            </>
          )}

          {/* WORKER: accepted → start job */}
          {role === "worker" && booking.status === "accepted" && (
            <button disabled={busy} onClick={handleStartWork}
              style={{ padding:"8px 18px", borderRadius:9, border:"none", background:"linear-gradient(135deg,#7c3aed,#a78bfa)", color:"white", fontSize:12, fontWeight:700, cursor:busy ? "not-allowed" : "pointer", fontFamily:"inherit", display:"flex", alignItems:"center", gap:6, opacity:busy ? 0.7 : 1, boxShadow:"0 3px 10px rgba(124,58,237,.3)" }}>
              <span>▶</span> {t("bookingCard.start")}
            </button>
          )}

          {/* WORKER: request cancellation (once accepted, cancellation needs the customer's approval) */}
          {role === "worker" && booking.status === "accepted" && !pc && (
            <button disabled={busy} onClick={() => setShowCancelModal(true)}
              style={{ padding:"8px 14px", borderRadius:9, border:"1.5px solid #fecaca", background:"#fef2f2", color:"#dc2626", fontSize:12, fontWeight:700, cursor:busy ? "not-allowed" : "pointer", fontFamily:"inherit", display:"flex", alignItems:"center", gap:6, opacity:busy ? 0.7 : 1 }}>
              <Icon name="x" size={12} color="#dc2626" /> Request Cancellation
            </button>
          )}

          {/* WORKER: "Complete Job" — locks final amount (incl. any extra-time charge) and notifies the customer */}
          {role === "worker" && booking.status === "in_progress" && !booking.workerMarkedCompleteAt && (
            <button disabled={busy} onClick={handleWorkerCompleteJob}
              style={{ padding:"8px 18px", borderRadius:9, border:"none", background:"linear-gradient(135deg,#16a34a,#22c55e)", color:"white", fontSize:12, fontWeight:700, cursor:busy ? "not-allowed" : "pointer", fontFamily:"inherit", display:"flex", alignItems:"center", gap:6, opacity:busy ? 0.7 : 1, boxShadow:"0 3px 10px rgba(22,163,74,.30)" }}>
              <Icon name="check-circle" size={12} color="white" /> Complete Job
            </button>
          )}

          {/* WORKER: request cancellation while job is in progress */}
          {role === "worker" && booking.status === "in_progress" && !pc && (
            <button disabled={busy} onClick={() => setShowCancelModal(true)}
              style={{ padding:"8px 14px", borderRadius:9, border:"1.5px solid #fecaca", background:"#fef2f2", color:"#dc2626", fontSize:12, fontWeight:700, cursor:busy ? "not-allowed" : "pointer", fontFamily:"inherit", display:"flex", alignItems:"center", gap:6, opacity:busy ? 0.7 : 1 }}>
              <Icon name="x" size={12} color="#dc2626" /> Request Cancellation
            </button>
          )}

          {/* WORKER: chat + navigate + call */}
          {role === "worker" && ["accepted","in_progress"].includes(booking.status) && onChat && (
            <button onClick={() => onChat(booking)}
              style={{ padding:"8px 14px", borderRadius:9, border:"1.5px solid #bfdbfe", background:"#eff6ff", color:"#1d4ed8", fontSize:12, fontWeight:700, cursor:"pointer", fontFamily:"inherit", display:"flex", alignItems:"center", gap:6 }}>
              <Icon name="message-circle" size={12} color="#1d4ed8" /> {t("bookingCard.chat")}
            </button>
          )}
          {role === "worker" && ["accepted","in_progress"].includes(booking.status) && onNavigate && (booking.userLat || booking.userAddress) && (
            <button onClick={() => onNavigate(booking)}
              style={{ padding:"8px 14px", borderRadius:9, border:"1.5px solid var(--primary-border)", background:"var(--primary-bg)", color:"var(--primary-dark)", fontSize:12, fontWeight:700, cursor:"pointer", fontFamily:"inherit", display:"flex", alignItems:"center", gap:6 }}>
              <Icon name="map-pin" size={12} color="var(--primary)" /> {t("bookingCard.navigate")}
            </button>
          )}
          {role === "worker" && ["accepted","in_progress"].includes(booking.status) && booking.userPhone && (
            <a href={`tel:${booking.userPhone}`}
              style={{ padding:"8px 14px", borderRadius:9, border:"1.5px solid #bbf7d0", background:"#f0fdf4", color:"#15803d", fontSize:12, fontWeight:700, cursor:"pointer", fontFamily:"inherit", display:"flex", alignItems:"center", gap:6, textDecoration:"none" }}>
              <Icon name="phone" size={12} color="#16a34a" /> Call
            </a>
          )}

          {/* USER: chat */}
          {role === "user" && ["accepted","in_progress"].includes(booking.status) && onChat && (
            <button onClick={() => onChat(booking)}
              style={{ padding:"8px 14px", borderRadius:9, border:"1.5px solid #bfdbfe", background:"#eff6ff", color:"#1d4ed8", fontSize:12, fontWeight:700, cursor:"pointer", fontFamily:"inherit", display:"flex", alignItems:"center", gap:6 }}>
              <Icon name="message-circle" size={12} color="#1d4ed8" /> {t("bookingCard.chat")}
            </button>
          )}

          {/* USER: Complete button — opens payment method selection modal */}
          {role === "user" && booking.status === "in_progress" && (
            <button
              disabled={busy}
              onClick={() => setShowPaymentModal(true)}
              style={{ padding:"8px 18px", borderRadius:9, border:"none", background:"linear-gradient(135deg,#16a34a,#22c55e)", color:"white", fontSize:12, fontWeight:700, cursor:busy ? "not-allowed" : "pointer", fontFamily:"inherit", display:"flex", alignItems:"center", gap:6, opacity:busy ? 0.7 : 1, boxShadow:"0 3px 10px rgba(22,163,74,.30)" }}
            >
              <Icon name="check-circle" size={12} color="white" /> {t("bookingCard.complete")}
            </button>
          )}

          {/* USER: request cancellation (once accepted, cancellation needs the worker's approval) */}
          {role === "user" && ["accepted","in_progress"].includes(booking.status) && !pc && (
            <button disabled={busy} onClick={() => setShowCancelModal(true)}
              style={{ padding:"8px 14px", borderRadius:9, border:"1.5px solid #fecaca", background:"#fef2f2", color:"#dc2626", fontSize:12, fontWeight:700, cursor:busy ? "not-allowed" : "pointer", fontFamily:"inherit", display:"flex", alignItems:"center", gap:6, opacity:busy ? 0.7 : 1 }}>
              <Icon name="x" size={12} color="#dc2626" /> Request Cancellation
            </button>
          )}

          {/* USER: confirmed status badge */}
          {role === "user" && booking.status === "confirmed" && (
            <div style={{ display:"flex", alignItems:"center", gap:8, padding:"8px 14px", background:"#f0fdf4", border:"1.5px solid #86efac", borderRadius:9 }}>
              <span style={{ fontSize:14 }}>✅</span>
              <div>
                <span style={{ fontSize:12, fontWeight:700, color:"var(--primary)" }}>Payment Confirmed</span>
                {booking.paymentMode && booking.paymentMode !== "pending" && (
                  <span style={{ fontSize:11, color:"var(--muted)", marginLeft:6 }}>
                    via {booking.paymentMode === "upi" ? "UPI" : "Cash"}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* USER: delete booking (pending, rejected, confirmed) */}
          {role === "user" && ["pending","rejected","confirmed","cancelled"].includes(booking.status) && onDelete && (
            <button
              disabled={busy}
              onClick={() => {
                if (window.confirm(`Delete this ${booking.status} booking?\n\nBooking: ${booking.category || "Service"} with ${booking.workerName}\nDate: ${booking.date}\n\nThis action cannot be undone.`))
                  act(() => onDelete(booking.id));
              }}
              style={{ padding:"8px 14px", borderRadius:9, border:"1.5px solid #fecaca", background:"#fef2f2", color:"#dc2626", fontSize:12, fontWeight:700, cursor:busy ? "not-allowed" : "pointer", fontFamily:"inherit", display:"flex", alignItems:"center", gap:6, opacity:busy ? 0.7 : 1, transition:"all .15s" }}
            >
              <Icon name="trash" size={12} color="#dc2626" /> Delete Booking
            </button>
          )}

          {/* WORKER: delete booking (rejected or confirmed) */}
          {role === "worker" && ["rejected","confirmed","cancelled"].includes(booking.status) && onDelete && (
            <button onClick={() => { if (window.confirm("Delete this booking record?")) onDelete(booking.id); }}
              style={{ padding:"8px 14px", borderRadius:9, border:"1.5px solid #fecaca", background:"#fef2f2", color:"#dc2626", fontSize:12, fontWeight:700, cursor:"pointer", fontFamily:"inherit", display:"flex", alignItems:"center", gap:6 }}>
              <Icon name="trash" size={12} color="#dc2626" /> Delete
            </button>
          )}

          {/* ADMIN: delete */}
          {role === "admin" && onDelete && (
            <button onClick={() => onDelete(booking.id)}
              style={{ padding:"8px 14px", borderRadius:9, border:"1.5px solid #fecaca", background:"#fef2f2", color:"#dc2626", fontSize:12, fontWeight:700, cursor:"pointer", fontFamily:"inherit", display:"flex", alignItems:"center", gap:6 }}>
              <Icon name="trash" size={12} color="#dc2626" /> Delete
            </button>
          )}

          {/* Booking ID */}
          <span style={{ marginLeft:"auto", fontSize:11, color:"var(--muted-light)", alignSelf:"center", fontFamily:"monospace" }}>
            #{String(booking.id || "").slice(-6)}
          </span>
        </div>

        {/* ── Rating Section (user, confirmed booking) ── */}
        {role === "user" && booking.status === "confirmed" && booking.paymentStatus === "paid" && (
          <div style={{ padding: "0 20px 20px" }}>
            <div style={{ height: 1, background: "var(--border)", marginBottom: 16 }} />
            <RatingSubmitForm
              booking={booking}
              onRated={onRated}
              onToast={onToast}
            />
          </div>
        )}
      </div>
    </>
  );
}
