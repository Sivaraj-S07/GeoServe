import { useState } from "react";

const overlayStyle = {
  position: "fixed", inset: 0, background: "rgba(15,23,42,.55)",
  display: "flex", alignItems: "center", justifyContent: "center",
  zIndex: 1000, padding: 16, backdropFilter: "blur(2px)",
};

const cardStyle = {
  background: "var(--surface)", borderRadius: 18, padding: "26px 24px",
  width: "100%", maxWidth: 440, boxShadow: "0 20px 60px rgba(0,0,0,.25)",
  animation: "fadeInUp .22s ease",
};

/* ─── Request Cancellation Modal ────────────────────────────────────────── */
export function RequestCancellationModal({ booking, otherPartyName, onSubmit, onCancel, busy }) {
  const [reason, setReason] = useState("");
  const trimmed = reason.trim();

  return (
    <div style={overlayStyle} onClick={onCancel}>
      <div style={cardStyle} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
          <div style={{ width: 40, height: 40, borderRadius: 12, background: "#fef2f2", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>⚠️</div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 16, color: "var(--text)" }}>Request Cancellation</div>
            <div style={{ fontSize: 12, color: "var(--muted)" }}>#{booking.id} · {booking.category || "Service"}</div>
          </div>
        </div>

        <div style={{ fontSize: 13, color: "var(--muted)", background: "var(--bg)", borderRadius: 10, padding: "10px 12px", marginBottom: 14, lineHeight: 1.5 }}>
          This booking has already been accepted, so it can't be cancelled directly.
          {otherPartyName ? ` ${otherPartyName} will be asked to approve or reject your request.` : " The other party will be asked to approve or reject your request."}
          {" "}It stays active until they respond.
        </div>

        <label style={{ fontSize: 12, fontWeight: 700, color: "var(--text)", display: "block", marginBottom: 6 }}>
          Reason for cancellation *
        </label>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Schedule conflict, no longer needed, found another provider…"
          rows={3}
          maxLength={300}
          style={{ width: "100%", padding: "10px 12px", borderRadius: 10, border: "1.5px solid var(--border)", background: "var(--bg)", color: "var(--text)", fontSize: 13, fontFamily: "inherit", boxSizing: "border-box", resize: "vertical", marginBottom: 16 }}
        />

        <div style={{ display: "flex", gap: 10 }}>
          <button
            onClick={onCancel}
            style={{ flex: 1, padding: "12px", borderRadius: 10, border: "1.5px solid var(--border)", background: "var(--surface)", color: "var(--muted)", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}
          >
            Never Mind
          </button>
          <button
            disabled={busy || !trimmed}
            onClick={() => onSubmit(trimmed)}
            style={{ flex: 2, padding: "12px", borderRadius: 10, border: "none", background: (busy || !trimmed) ? "#fca5a5" : "linear-gradient(135deg,#dc2626,#ef4444)", color: "white", fontSize: 13, fontWeight: 800, cursor: (busy || !trimmed) ? "not-allowed" : "pointer", fontFamily: "inherit" }}
          >
            {busy ? "Sending…" : "Send Cancellation Request"}
          </button>
        </div>
      </div>
      <style>{`@keyframes fadeInUp { from{opacity:0;transform:translateY(16px)} to{opacity:1;transform:translateY(0)} }`}</style>
    </div>
  );
}

/* ─── Pending Cancellation Banner (inline, shown on the booking card) ───── */
export function PendingCancellationBanner({ pendingCancellation, isTarget, onRespond, busy }) {
  const [showRespond, setShowRespond] = useState(false);
  const [note, setNote] = useState("");

  if (!pendingCancellation) return null;

  if (!isTarget) {
    return (
      <div style={{ margin: "0 20px 16px", padding: "14px 16px", background: "linear-gradient(135deg,#fffbeb,var(--amber-bg))", border: "2px solid #fde68a", borderRadius: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 20 }}>⏳</span>
          <div>
            <div style={{ fontWeight: 800, fontSize: 13, color: "#92400e" }}>Cancellation Requested — Awaiting Response</div>
            <div style={{ fontSize: 12, color: "#92400e", marginTop: 2 }}>
              You asked to cancel this booking. It stays active until the other party responds.
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ margin: "0 20px 16px", padding: "16px 18px", background: "linear-gradient(135deg,#fef2f2,#fff5f5)", border: "2px solid #fecaca", borderRadius: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
        <span style={{ fontSize: 20 }}>⚠️</span>
        <div>
          <div style={{ fontWeight: 800, fontSize: 13, color: "#991b1b" }}>Cancellation Request Received</div>
          <div style={{ fontSize: 12, color: "#991b1b", marginTop: 2 }}>The other party wants to cancel this booking.</div>
        </div>
      </div>
      {pendingCancellation.reason && (
        <div style={{ fontSize: 12, color: "#7f1d1d", background: "var(--surface)", border: "1px solid #fecaca", borderRadius: 8, padding: "8px 12px", marginBottom: 12, fontStyle: "italic" }}>
          "{pendingCancellation.reason}"
        </div>
      )}

      {!showRespond ? (
        <div style={{ display: "flex", gap: 8 }}>
          <button
            disabled={busy}
            onClick={() => onRespond("approve")}
            style={{ flex: 1, padding: "10px", borderRadius: 9, border: "none", background: busy ? "#fca5a5" : "linear-gradient(135deg,#dc2626,#ef4444)", color: "white", fontSize: 12, fontWeight: 800, cursor: busy ? "not-allowed" : "pointer", fontFamily: "inherit" }}
          >
            ✓ Approve — Cancel Booking
          </button>
          <button
            disabled={busy}
            onClick={() => setShowRespond(true)}
            style={{ flex: 1, padding: "10px", borderRadius: 9, border: "1.5px solid #fecaca", background: "var(--surface)", color: "#991b1b", fontSize: 12, fontWeight: 800, cursor: busy ? "not-allowed" : "pointer", fontFamily: "inherit" }}
          >
            ✕ Reject — Keep Active
          </button>
        </div>
      ) : (
        <div>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional note (why you're rejecting this)"
            rows={2}
            maxLength={300}
            style={{ width: "100%", padding: "8px 10px", borderRadius: 8, border: "1.5px solid #fecaca", background: "var(--surface)", color: "var(--text)", fontSize: 12, fontFamily: "inherit", boxSizing: "border-box", resize: "vertical", marginBottom: 8 }}
          />
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={() => setShowRespond(false)} style={{ flex: 1, padding: "9px", borderRadius: 8, border: "1.5px solid var(--border)", background: "var(--surface)", color: "var(--muted)", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>Back</button>
            <button
              disabled={busy}
              onClick={() => onRespond("reject", note.trim())}
              style={{ flex: 2, padding: "9px", borderRadius: 8, border: "none", background: busy ? "#fca5a5" : "linear-gradient(135deg,#dc2626,#ef4444)", color: "white", fontSize: 12, fontWeight: 800, cursor: busy ? "not-allowed" : "pointer", fontFamily: "inherit" }}
            >
              {busy ? "Submitting…" : "Confirm Rejection"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
