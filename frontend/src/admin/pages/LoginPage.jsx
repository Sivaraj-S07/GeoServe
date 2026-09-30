import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAdmin } from "../context/AuthContext";
import { useTranslation } from "react-i18next";
import Icon from "../components/Icon";
import "./AdminLoginPage.css";

// Briefly flags a "shake" animation state (used on validation/auth errors)
function triggerShake(setter) {
  setter(true);
  setTimeout(() => setter(false), 420);
}

// -- Command-center ambient backdrop: mesh gradient + grid + radar sweep --
function AdminAmbient() {
  const pins = [
    { top: "14%", left: "10%", delay: "0s", size: 20 },
    { top: "72%", left: "7%", delay: "1.3s", size: 15 },
    { top: "20%", left: "88%", delay: "0.6s", size: 17 },
    { top: "80%", left: "85%", delay: "2s", size: 22 },
  ];
  return (
    <div className="adm-ambient" aria-hidden="true">
      <div className="adm-ambient-grid" />
      <div className="adm-ambient-ring" style={{ width: 520, height: 520 }} />
      <div className="adm-ambient-ring" style={{ width: 340, height: 340 }} />
      <div className="adm-ambient-sweep" />
      {pins.map((p, i) => (
        <div key={i} className="adm-ambient-pin" style={{ top: p.top, left: p.left, animationDelay: p.delay }}>
          <svg viewBox="0 0 24 24" fill="none" width={p.size} height={p.size}>
            <path d="M12 22s7-7.58 7-12.5A7 7 0 0 0 5 9.5C5 14.42 12 22 12 22Z" fill="#ffffff" />
            <circle cx="12" cy="9.5" r="2.6" fill="#0a0f1f" />
          </svg>
        </div>
      ))}
    </div>
  );
}

// -- Full-card success overlay: animated checkmark + label --
function AdminSuccessOverlay({ label }) {
  return (
    <div className="adm-success">
      <div className="adm-success-circle">
        <svg width="34" height="34" viewBox="0 0 24 24" fill="none">
          <path className="adm-success-check" d="M4 12.5 9.5 18 20 6" stroke="#34d399" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <div className="adm-success-label">{label}</div>
    </div>
  );
}

export default function LoginPage({ onToast }) {
  const { login, admin } = useAdmin();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [show, setShow] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);
  const [success, setSuccess] = useState(null);

  useEffect(() => { if (admin) navigate("/admin", { replace: true }); }, [admin, navigate]);

  const submit = async () => {
    if (!email || !pass) { setErr(t("adminLogin.fillBoth")); triggerShake(setShake); return; }
    setBusy(true); setErr("");
    try {
      await login(email, pass);
      onToast(t("login.welcomeBack2", { name: "Admin" }));
      setBusy(false);
      setSuccess({ label: t("login.welcomeBack2", { name: "Admin" }) });
      setTimeout(() => navigate("/admin", { replace: true }), 650);
      return;
    } catch (e) {
      let msg = e.message || t("adminLogin.invalidCreds");
      if (e.status === 408 || msg.toLowerCase().includes("timeout") || msg.toLowerCase().includes("timed out")) {
        msg = "Cannot reach the backend server. Make sure the backend is running and VITE_API_URL is set correctly in your .env file.";
      } else if (e.status === 403) {
        msg = "Access denied. This account does not have admin privileges.";
      } else if (e.status === 401) {
        msg = "Invalid email or password. Please check your admin credentials and try again.";
      } else if (!e.status && msg.toLowerCase().includes("network")) {
        msg = "Network error — backend server may be offline. Check VITE_API_URL in admin-panel/.env";
      }
      setErr(msg);
      triggerShake(setShake);
    }
    setBusy(false);
  };

  const features = [
    { icon: "zap", text: "Real-time booking oversight", bg: "linear-gradient(135deg,#2563eb,#3b82f6)" },
    { icon: "shield", text: "Worker verification & approval", bg: "linear-gradient(135deg,#059669,#10b981)" },
    { icon: "credit-card", text: "Commission & wallet management", bg: "linear-gradient(135deg,#d4af6a,#b8935a)" },
  ];

  return (
    <div className="adm-auth">
      <AdminAmbient />

      <div className="adm-hero">
        <div className="adm-hero-brand">
          <img src="/logo.svg" alt="GeoServe" width={48} height={48} />
          <span className="adm-hero-brand-name">GeoServe</span>
        </div>

        <div className="adm-hero-eyebrow">
          <span className="adm-hero-eyebrow-dot" />
          Admin Portal
        </div>

        <h1 className="adm-hero-title">
          <span className="grad">Platform</span><br />
          <span className="dim">Administration</span><br />
          Dashboard
        </h1>
        <p className="adm-hero-copy">{t("adminLogin.desc")}</p>

        <div className="adm-hero-features">
          {features.map((f, i) => (
            <div key={i} className="adm-hero-feature" style={{ animationDelay: `${0.15 + i * 0.1}s` }}>
              <div className="adm-hero-feature-icon" style={{ background: f.bg }}>
                <Icon name={f.icon} size={17} color="#fff" />
              </div>
              <span className="adm-hero-feature-text">{f.text}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="adm-form-panel">
        <div className="adm-card-wrap">
          <div className="adm-card-glow" />
          <div className={`adm-card${shake ? " is-shake" : ""}`}>
            {success && <AdminSuccessOverlay label={success.label} />}

            <div className="adm-card-mobile-brand">
              <img src="/logo.svg" alt="GeoServe" width={28} height={28} style={{ borderRadius: "50%" }} />
              <span>GeoServe</span>
            </div>

            <div className="adm-card-badge">
              <Icon name="shield" size={24} color="#fff" strokeWidth={2} />
            </div>

            <div className="adm-card-head">
              <h2 className="adm-card-title">{t("adminLogin.signIn")}</h2>
              <p className="adm-card-sub">{t("adminLogin.signInDesc")}</p>
            </div>

            {err && (
              <div className="adm-alert">
                <Icon name="alert-circle" size={14} color="#fca5a5" />
                <span>{err}</span>
              </div>
            )}

            <div className="adm-form">
              <div className="adm-field">
                <label>{t("adminLogin.email")}</label>
                <div className="adm-input-wrap">
                  <span className="adm-input-icon"><Icon name="mail" size={15} /></span>
                  <input
                    type="email" value={email} onChange={e => setEmail(e.target.value)}
                    placeholder="geoserve@gmail.com" onKeyDown={e => e.key === "Enter" && submit()}
                    autoComplete="username"
                  />
                </div>
              </div>

              <div className="adm-field">
                <label>{t("adminLogin.password")}</label>
                <div className="adm-input-wrap">
                  <span className="adm-input-icon"><Icon name="lock" size={15} /></span>
                  <input
                    type={show ? "text" : "password"} value={pass} onChange={e => setPass(e.target.value)}
                    placeholder="Enter admin password" onKeyDown={e => e.key === "Enter" && submit()}
                    autoComplete="current-password" style={{ paddingRight: 40 }}
                  />
                  <button type="button" onClick={() => setShow(s => !s)} className="adm-input-eye" aria-label={show ? "Hide password" : "Show password"}>
                    <Icon name={show ? "eye-off" : "eye"} size={16} />
                  </button>
                </div>
              </div>

              <button onClick={submit} disabled={busy} className="adm-submit-btn">
                {busy ? (<><div className="adm-spinner" /> {t("adminLogin.signingIn")}</>) : (<><Icon name="lock" size={15} color="#fff" /> {t("adminLogin.signInBtn")}</>)}
              </button>
            </div>

            <p className="adm-card-foot">
              <Icon name="shield" size={12} />
              {t("adminLogin.securedNote")}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
