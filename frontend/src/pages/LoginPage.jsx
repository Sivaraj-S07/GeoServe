import { useState, useEffect, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useTranslation } from "react-i18next";
import * as api from "../api";
import Icon, { CategoryLabel } from "../components/Icon";
import PincodeSelector from "../components/PincodeSelector";
import LanguageSwitcher from "../components/LanguageSwitcher";
import ThemeToggle from "../components/ThemeToggle";
import { getLocalizedName } from "../utils/localizedName";
import "./AuthPage.css";

const LOGIN_REDIRECTS = { worker: "/worker", user: "/home" };
const VERIFY_STATUSES = ["unverified", "rejected", undefined, null, ""];

// Briefly flags a "shake" animation state (used on validation/auth errors)
function triggerShake(setter) {
  setter(true);
  setTimeout(() => setter(false), 420);
}

// -- Ambient aurora hero visuals: gradient blobs + drifting pins --
function HeroAmbient() {
  const pins = [
    { top: "14%", left: "10%", delay: "0s", size: 20 },
    { top: "70%", left: "6%", delay: "1.4s", size: 16 },
    { top: "24%", left: "88%", delay: "0.7s", size: 18 },
    { top: "80%", left: "84%", delay: "2.1s", size: 22 },
  ];
  return (
    <>
      <div className="gsauth-hero-blob b1" />
      <div className="gsauth-hero-blob b2" />
      <div className="gsauth-hero-blob b3" />
      <div className="gsauth-hero-grid" aria-hidden="true" />
      {pins.map((p, i) => (
        <div key={i} className="gsauth-hero-pin" style={{ top: p.top, left: p.left, animationDelay: p.delay }} aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" width={p.size} height={p.size}>
            <path d="M12 22s7-7.58 7-12.5A7 7 0 0 0 5 9.5C5 14.42 12 22 12 22Z" fill="#c4b5fd" />
            <circle cx="12" cy="9.5" r="2.6" fill="#150f2c" />
          </svg>
        </div>
      ))}
      <div className="gsauth-hero-ping" style={{ top: "22%", left: "88%", marginLeft: -30, marginTop: -30 }} aria-hidden="true" />
      <div className="gsauth-hero-ping" style={{ top: "70%", left: "8%", marginLeft: -30, marginTop: -30, animationDelay: "1.6s" }} aria-hidden="true" />
    </>
  );
}

// -- Full-card success overlay: animated checkmark + label --
function SuccessOverlay({ label, accent = "#059669" }) {
  return (
    <div className="gsauth-success">
      <div className="gsauth-success-circle" style={{ background: `${accent}18` }}>
        <svg width="34" height="34" viewBox="0 0 24 24" fill="none">
          <path className="gsauth-success-check" d="M4 12.5 9.5 18 20 6" stroke={accent} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <div className="gsauth-success-label">{label}</div>
    </div>
  );
}

// -- Reusable menu-item for the three-dot dropdown --
function DotMenuItem({ icon, iconGrad, label, sub, onClick, danger, badge }) {
  return (
    <button onClick={onClick} className={`gsauth-menu-item${danger ? " is-danger" : ""}`}>
      <div className="gsauth-menu-item-icon" style={{ background: iconGrad }}>
        <Icon name={icon} size={15} color="#fff" strokeWidth={2.1} />
      </div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div className="gsauth-menu-item-label">{label}</div>
        <div className="gsauth-menu-item-sub">{sub}</div>
      </div>
      {badge && (
        <span style={{ background: "#e11d48", color: "#fff", fontSize: 10, fontWeight: 800, padding: "1px 6px", borderRadius: 10 }}>
          {badge}
        </span>
      )}
    </button>
  );
}

export default function LoginPage({ onToast }) {
  const { login, signup, user } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const { t, i18n } = useTranslation();

  const LOGIN_ROLES = [
    {
      id: "user", label: t("login.userRole"), subtitle: t("login.userSubtitle"),
      icon: "user", role: "role-user", color: "#6d28d9",
    },
    {
      id: "worker", label: t("login.workerRole"), subtitle: t("login.workerSubtitle"),
      icon: "briefcase", role: "role-worker", color: "#0d9488",
    },
  ];

  const SIGNUP_ROLES = [
    {
      id: "user", label: t("login.userAccount"), subtitle: t("login.userAccountSub"),
      icon: "user", role: "role-user", color: "#6d28d9",
    },
    {
      id: "worker", label: t("login.workerAccount"), subtitle: t("login.workerAccountSub"),
      icon: "briefcase", role: "role-worker", color: "#0d9488",
    },
  ];

  const [tab, setTab] = useState(loc.pathname === "/signup" ? "signup" : "signin");
  const [dotMenuOpen, setDotMenuOpen] = useState(false);
  const dotMenuRef = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      if (dotMenuRef.current && !dotMenuRef.current.contains(e.target)) {
        setDotMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const [siStep, setSiStep] = useState(1);
  const [siRole, setSiRole] = useState(null);
  const [siEmail, setSiEmail] = useState("");
  const [siPass, setSiPass] = useState("");
  const [siShowPass, setSiShowPass] = useState(false);
  const [siErr, setSiErr] = useState("");
  const [siBusy, setSiBusy] = useState(false);
  const [siShake, setSiShake] = useState(false);
  const [authSuccess, setAuthSuccess] = useState(null); // { label } while the success checkmark plays

  const [suStep, setSuStep] = useState(1);
  const [suRole, setSuRole] = useState(null);
  const [categories, setCategories] = useState([]);
  const [suShowPass, setSuShowPass] = useState(false);
  const [suF, setSuF] = useState({ nameEn:"", email:"", password:"", phone:"", categoryId:"", customCategory:"", bio:"", lat:"", lng:"", pincode:"", street:"", aadhaar:"" });
  const [suErr, setSuErr] = useState("");
  const [suBusy, setSuBusy] = useState(false);
  const [suShake, setSuShake] = useState(false);
  const [aadhaarErr, setAadhaarErr] = useState("");

  useEffect(() => { api.getCategories().then(setCategories).catch(() => {}); }, []);
  useEffect(() => {
    const refresh = () => { api.getCategories().then(setCategories).catch(() => {}); };
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  useEffect(() => {
    const target = tab === "signup" ? "/signup" : "/login";
    if (loc.pathname !== target) nav(target, { replace: true });
  }, [tab]);

  const switchTab = (next) => {
    if (next === tab) return;
    setTab(next);
  };

  const siRc = LOGIN_ROLES.find(r => r.id === siRole);
  const siSelectRole = (r) => { setSiRole(r.id); setSiEmail(""); setSiPass(""); setSiErr(""); setSiStep(2); };
  const siGoBack = () => { setSiStep(1); setSiErr(""); };
  const siSubmit = async () => {
    if (!siEmail || !siPass) { setSiErr(t("login.fillAllFields")); triggerShake(setSiShake); return; }
    setSiBusy(true); setSiErr("");
    try {
      const loggedUser = await login(siEmail, siPass, siRole);
      const firstName = (getLocalizedName(loggedUser, i18n.language) || loggedUser.name).split(" ")[0];
      onToast(t("login.welcomeBack2", { name: firstName }));
      setSiBusy(false);
      setAuthSuccess({ label: t("login.welcomeBack2", { name: firstName }) });
      setTimeout(() => {
        if (loggedUser.role === "worker" && VERIFY_STATUSES.includes(loggedUser.verification_status)) {
          nav("/verify-worker", { replace: true });
        } else {
          nav(LOGIN_REDIRECTS[loggedUser.role] || "/", { replace: true });
        }
      }, 650);
      return;
    } catch (e) {
      const msg = e.message || "";
      if (msg.includes("429") || msg.toLowerCase().includes("too many") || msg.toLowerCase().includes("rate")) {
        setSiErr("Too many login attempts. Please wait a moment and try again.");
      } else {
        setSiErr(msg || t("login.invalidCredentials"));
      }
      triggerShake(setSiShake);
    }
    setSiBusy(false);
  };

  const suRc = SIGNUP_ROLES.find(r => r.id === suRole);
  const suSet = (k, v) => setSuF(p => ({ ...p, [k]: v }));
  const suSelectRole = (r) => { setSuRole(r.id); setSuErr(""); setSuStep(2); };
  const suGoBack = () => { setSuStep(1); setSuErr(""); };
  const suGetLocation = () => {
    if (!navigator.geolocation) { setSuErr(t("login.geoNotSupported")); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => { suSet("lat", pos.coords.latitude.toFixed(6)); suSet("lng", pos.coords.longitude.toFixed(6)); },
      () => setSuErr(t("login.locationError"))
    );
  };
  const suFail = (msg) => { setSuErr(msg); triggerShake(setSuShake); };
  const suSubmit = async () => {
    if (!suF.nameEn.trim() || !suF.email || !suF.password) { suFail(t("login.fillRequired")); return; }
    if (!suF.email.toLowerCase().endsWith("@gmail.com")) { suFail(t("login.onlyGmail")); return; }
    if (suF.password.length < 6) { suFail(t("login.passwordMin6")); return; }
    if (!suF.phone || suF.phone.replace(/\D/g, "").length !== 10) { suFail(t("login.phoneMust10", { defaultValue: "Mobile number is required and must be exactly 10 digits" })); return; }
    if (suRole === "worker" && !suF.categoryId) { suFail(t("login.workerNeedsCategory", { defaultValue: "Please select a service category" })); return; }
    if (suRole === "worker" && suF.categoryId === "others" && !suF.customCategory?.trim()) { suFail(t("login.enterCustomCategory")); return; }
    if (suRole === "worker") {
      const aadhaarClean = (suF.aadhaar || "").replace(/\D/g, "");
      if (aadhaarClean.length !== 12) { suFail(t("login.aadhaarMust12", { defaultValue: "Aadhaar number must be exactly 12 digits" })); return; }
    }
    setSuBusy(true); setSuErr("");
    try {
      const newUser = await signup({ ...suF, role: suRole });
      const firstName = (newUser.nameEn || newUser.name || "").split(" ")[0];
      onToast(t("login.welcome", { name: firstName }));
      setSuBusy(false);
      setAuthSuccess({ label: t("login.welcome", { name: firstName }) });
      setTimeout(() => {
        nav(suRole === "worker" ? "/verify-worker" : "/home", { replace: true });
      }, 650);
      return;
    } catch (e) {
      suFail(e.message || t("login.signupFailed"));
    }
    setSuBusy(false);
  };

  const features = [
    { icon: "map-pin", text: t("login.features.location"), bg: "linear-gradient(135deg,#6d28d9,#8b5cf6)" },
    { icon: "calendar", text: t("login.features.booking"), bg: "linear-gradient(135deg,#0d9488,#0891b2)" },
    { icon: "shield", text: t("login.features.verified"), bg: "linear-gradient(135deg,#06b6d4,#3b82f6)" },
  ];

  // Sign out handler
  const handleSignOut = () => {
    setDotMenuOpen(false);
    localStorage.removeItem("gs_token");
    localStorage.removeItem("gs_user");
    window.location.href = "/login";
  };

  return (
    <div className="gsauth">

      {/* -- Top Navigation Bar -- */}
      <nav className="gsauth-nav">
        <div className="gsauth-brand">
          <img src="/logo.svg" alt="GeoServe" width={34} height={34} />
          <span className="gsauth-brand-name">Geo<span>Serve</span></span>
        </div>

        <div className="gsauth-nav-tagline">{t("login.navTagline")}</div>

        <div className="gsauth-nav-right">
          <ThemeToggle />
          <LanguageSwitcher />

          <div ref={dotMenuRef} className="gsauth-menu">
            <button
              onClick={() => setDotMenuOpen(o => !o)}
              aria-label="More options"
              aria-expanded={dotMenuOpen}
              className={`gsauth-icon-btn${dotMenuOpen ? " is-open" : ""}`}
            >
              <Icon name="more-vertical" size={17} color="currentColor" strokeWidth={2.4} />
            </button>

            {dotMenuOpen && (
              <div className="gsauth-menu-panel">
                <div className="gsauth-menu-head">
                  <div className="gsauth-menu-head-icon">
                    <img src="/logo.svg" alt="" width={24} height={24} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="gsauth-menu-head-title">GeoServe</div>
                    <div className="gsauth-menu-head-sub">
                      {user ? `Signed in as ${(getLocalizedName(user, i18n.language) || user.name || "").split(" ")[0]}` : t("login.localServicesPlatform", { defaultValue: "Local Services Platform" })}
                    </div>
                  </div>
                  {user && <div className="gsauth-menu-badge">{user.role}</div>}
                </div>

                <div className="gsauth-menu-section">
                  <div className="gsauth-menu-label">Navigation</div>

                  {user && (
                    <DotMenuItem icon="layout-grid" iconGrad="linear-gradient(135deg,#6d28d9,#8b5cf6)" label="Dashboard"
                      sub={user.role === "worker" ? "Worker portal" : "Your bookings & services"}
                      onClick={() => { setDotMenuOpen(false); nav(user.role === "worker" ? "/worker" : "/home"); }} />
                  )}
                  {user && (
                    <DotMenuItem icon="user" iconGrad="linear-gradient(135deg,#0891b2,#06b6d4)" label="My Profile"
                      sub="Edit personal information" onClick={() => { setDotMenuOpen(false); nav("/profile"); }} />
                  )}
                  {user?.role === "worker" && (
                    <DotMenuItem icon="tag" iconGrad="linear-gradient(135deg,#7c3aed,#8b5cf6)" label="My Pricing"
                      sub="Set & manage service rates" onClick={() => { setDotMenuOpen(false); nav("/worker"); }} />
                  )}
                  {!user && (
                    <DotMenuItem icon="user" iconGrad="linear-gradient(135deg,#6d28d9,#8b5cf6)" label={t("login.signIn")}
                      sub="Access your account" onClick={() => { setDotMenuOpen(false); switchTab("signin"); }} />
                  )}
                  {!user && (
                    <DotMenuItem icon="user-plus" iconGrad="linear-gradient(135deg,#0d9488,#10b981)" label={t("login.signUp")}
                      sub="Create a free account" onClick={() => { setDotMenuOpen(false); switchTab("signup"); }} />
                  )}
                  <DotMenuItem icon="help-circle" iconGrad="linear-gradient(135deg,#d97706,#f59e0b)" label="Support Center"
                    sub="Get help & contact us" onClick={() => { setDotMenuOpen(false); nav("/support"); }} />
                </div>

                <div className="gsauth-menu-divider" />

                <div className="gsauth-menu-section">
                  <div className="gsauth-menu-label">Preferences</div>
                  <div className="gsauth-menu-toggle-row">
                    <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
                      <div className="gsauth-menu-item-icon" style={{ background: "linear-gradient(135deg,#7c3aed,#a78bfa)" }}>
                        <Icon name="moon" size={15} color="#fff" strokeWidth={2.1} />
                      </div>
                      <div>
                        <div className="gsauth-menu-item-label">{t("profilePage.darkMode")}</div>
                        <div className="gsauth-menu-item-sub">Light / Dark theme</div>
                      </div>
                    </div>
                    <ThemeToggle />
                  </div>
                </div>

                {user && (
                  <>
                    <div className="gsauth-menu-divider" />
                    <div className="gsauth-menu-section" style={{ paddingBottom: 8 }}>
                      <DotMenuItem icon="log-out" iconGrad="linear-gradient(135deg,#ef4444,#f87171)" label="Sign Out"
                        sub="Log out of your account" danger onClick={handleSignOut} />
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </nav>

      <div className="gsauth-body">

        {/* Left branding hero panel */}
        <div className="gsauth-hero">
          <HeroAmbient />
          <div className="gsauth-hero-content">
            <div className="gsauth-hero-logo">
              <img src="/logo.svg" alt="GeoServe" width={52} height={52} />
              <span className="gsauth-hero-logo-text">Geo<span>Serve</span></span>
            </div>
            <h1 className="gsauth-hero-title">
              Connect with<br /><span>skilled workers</span><br />near you.
            </h1>
            <p className="gsauth-hero-copy">
              Find trusted local professionals for any job, book instantly, and track progress -- all in one seamless platform.
            </p>
            <div className="gsauth-hero-features">
              {features.map((f, i) => (
                <div key={i} className="gsauth-hero-feature">
                  <div className="gsauth-hero-feature-icon" style={{ background: f.bg }}>
                    <Icon name={f.icon} size={17} color="#fff" />
                  </div>
                  <span className="gsauth-hero-feature-text">{f.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right form panel */}
        <div className="gsauth-form-panel">
          <div className={`gsauth-card gsauth-fade${(siShake || suShake) ? " is-shake" : ""}`}>

            {authSuccess && <SuccessOverlay label={authSuccess.label} accent={(siRc || suRc)?.color || "#059669"} />}
            <div className="gsauth-card-topbar" />

            <div className="gsauth-card-head">
              <div className="gsauth-card-mobile-logo">
                <img src="/logo.svg" alt="GeoServe" width={30} height={30} />
                <span className="gsauth-card-mobile-logo-text">Geo<span>Serve</span></span>
              </div>

              <div className="gsauth-tabs">
                {[
                  { key: "signin", label: t("login.signIn"), icon: "user" },
                  { key: "signup", label: t("login.signUp"), icon: "user-plus" },
                ].map(({ key, label, icon }) => {
                  const active = tab === key;
                  return (
                    <button key={key} onClick={() => switchTab(key)} className={`gsauth-tab${active ? " is-active" : ""}`}>
                      <Icon name={icon} size={15} color={active ? "#6d28d9" : "var(--ga-muted-2)"} />
                      {label}
                      {active && <span className="gsauth-tab-dot" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="gsauth-card-body">

              {/* SIGN IN TAB */}
              {tab === "signin" && (
                <div className="gsauth-fade">
                  <div className="gsauth-pane-head">
                    <h2 className="gsauth-pane-title">
                      {siStep === 1 ? t("login.welcomeBack") : t("login.signInAs", { role: siRc?.label })}
                    </h2>
                    <p className="gsauth-pane-sub">
                      {siStep === 1 ? t("login.chooseAccountType") : t("login.enterCredentials")}
                    </p>
                  </div>

                  {siStep === 1 && (
                    <div className="gsauth-fade">
                      <div className="gsauth-role-list">
                        {LOGIN_ROLES.map((r) => (
                          <button key={r.id} onClick={() => siSelectRole(r)} className={`gsauth-role-btn ${r.role}`}>
                            <div className={`gsauth-role-icon ${r.role}`}>
                              <Icon name={r.icon} size={21} color="white" />
                            </div>
                            <div className="gsauth-role-text">
                              <div className="gsauth-role-label">{r.label}</div>
                              <div className="gsauth-role-sub">{r.subtitle}</div>
                            </div>
                            <Icon name="chevron-right" size={14} color="var(--ga-muted-2)" />
                          </button>
                        ))}
                      </div>
                      <p className="gsauth-foot-note">
                        {t("login.noAccount")}{" "}
                        <button onClick={() => switchTab("signup")} className="gsauth-link-btn">{t("login.createOne")}</button>
                      </p>
                    </div>
                  )}

                  {siStep === 2 && siRc && (
                    <div className="gsauth-fade">
                      <div className={`gsauth-selected-chip ${siRc.role}`}>
                        <div className="gsauth-selected-chip-main">
                          <div className={`gsauth-selected-chip-icon ${siRc.role}`}>
                            <Icon name={siRc.icon} size={14} color="white" />
                          </div>
                          <div>
                            <div className={`gsauth-selected-chip-label ${siRc.role}`}>{siRc.label}</div>
                            <div className="gsauth-selected-chip-sub">{siRc.subtitle}</div>
                          </div>
                        </div>
                        <button onClick={siGoBack} className="gsauth-change-btn">
                          <Icon name="arrow-left" size={11} color="var(--ga-muted)" /> {t("common.change")}
                        </button>
                      </div>

                      {siErr && (
                        <div className="gsauth-alert is-error">
                          <Icon name="alert-circle" size={14} color="var(--ga-red)" /> {siErr}
                        </div>
                      )}

                      <div className="gsauth-form">
                        <div className="gsauth-field">
                          <label>{t("login.emailAddress")}</label>
                          <input type="email" value={siEmail} onChange={e => setSiEmail(e.target.value)} placeholder={t("login.emailPlaceholder")} onKeyDown={e => e.key === "Enter" && siSubmit()} />
                        </div>
                        <div className="gsauth-field">
                          <label>{t("login.password")}</label>
                          <div className="gsauth-input-wrap">
                            <input type={siShowPass ? "text" : "password"} value={siPass} onChange={e => setSiPass(e.target.value)} placeholder={t("login.passwordPlaceholder")} onKeyDown={e => e.key === "Enter" && siSubmit()} style={{ paddingRight: 44 }} />
                            <button onClick={() => setSiShowPass(s => !s)} className="gsauth-input-eye" type="button">
                              <Icon name={siShowPass ? "eye-off" : "eye"} size={15} color="var(--ga-muted)" />
                            </button>
                          </div>
                        </div>
                        <button onClick={siSubmit} disabled={siBusy} className={`gsauth-submit-btn ${siRc.role}`}>
                          {siBusy ? (<><div className="gsauth-spinner" /> {t("login.signingIn")}</>) : (<><Icon name={siRc.icon} size={15} color="white" /> {t("login.signInAsRole", { role: siRc.label })}</>)}
                        </button>
                      </div>
                      <p className="gsauth-foot-note">
                        {t("login.noAccountQ")}{" "}
                        <button onClick={() => switchTab("signup")} className="gsauth-link-btn">{t("login.signUp")}</button>
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* SIGN UP TAB */}
              {tab === "signup" && (
                <div className="gsauth-fade">
                  <div className="gsauth-pane-head">
                    <h2 className="gsauth-pane-title">
                      {suStep === 1 ? t("login.createAccount") : t("login.settingUp", { role: suRc?.label })}
                    </h2>
                    <p className="gsauth-pane-sub">
                      {suStep === 1 ? t("login.chooseTypeToCreate") : t("login.fillDetails")}
                    </p>
                  </div>

                  {suStep === 1 && (
                    <div className="gsauth-fade">
                      <div className="gsauth-role-list">
                        {SIGNUP_ROLES.map((r) => (
                          <button key={r.id} onClick={() => suSelectRole(r)} className={`gsauth-role-btn ${r.role}`}>
                            <div className={`gsauth-role-icon ${r.role}`}>
                              <Icon name={r.icon} size={21} color="white" />
                            </div>
                            <div className="gsauth-role-text">
                              <div className="gsauth-role-label">{r.label}</div>
                              <div className="gsauth-role-sub">{r.subtitle}</div>
                            </div>
                            <Icon name="chevron-right" size={14} color="var(--ga-muted-2)" />
                          </button>
                        ))}
                      </div>
                      <p className="gsauth-foot-note">
                        {t("login.alreadyHaveAccount")}{" "}
                        <button onClick={() => switchTab("signin")} className="gsauth-link-btn">{t("login.signIn")}</button>
                      </p>
                    </div>
                  )}

                  {suStep === 2 && suRc && (
                    <div className="gsauth-fade">
                      <div className={`gsauth-selected-chip ${suRc.role}`}>
                        <div className="gsauth-selected-chip-main">
                          <div className={`gsauth-selected-chip-icon ${suRc.role}`}>
                            <Icon name={suRc.icon} size={14} color="white" />
                          </div>
                          <div>
                            <div className={`gsauth-selected-chip-label ${suRc.role}`}>{suRc.label}</div>
                            <div className="gsauth-selected-chip-sub">{suRc.subtitle}</div>
                          </div>
                        </div>
                        <button onClick={suGoBack} className="gsauth-change-btn">
                          <Icon name="arrow-left" size={11} color="var(--ga-muted)" /> {t("common.change")}
                        </button>
                      </div>

                      {suErr && (
                        <div className="gsauth-alert is-error">
                          <Icon name="alert-circle" size={14} color="var(--ga-red)" /> {suErr}
                        </div>
                      )}

                      <div className="gsauth-form">
                        <div className="gsauth-field"><label>{t("login.fullName", { defaultValue: "Name *" })}</label><input value={suF.nameEn} onChange={e => suSet("nameEn", e.target.value)} placeholder={t("login.fullNamePlaceholder", { defaultValue: "Your full name" })} /></div>
                        <div className="gsauth-field"><label>{t("login.gmailAddress")}</label><input type="email" value={suF.email} onChange={e => suSet("email", e.target.value)} placeholder={t("login.gmailPlaceholder")} /></div>
                        <div className="gsauth-field">
                          <label>{t("login.passwordField")}</label>
                          <div className="gsauth-input-wrap">
                            <input type={suShowPass ? "text" : "password"} value={suF.password} onChange={e => suSet("password", e.target.value)} placeholder={t("login.minPassword")} style={{ paddingRight: 44 }} />
                            <button onClick={() => setSuShowPass(s => !s)} className="gsauth-input-eye" type="button">
                              <Icon name={suShowPass ? "eye-off" : "eye"} size={15} color="var(--ga-muted)" />
                            </button>
                          </div>
                        </div>

                        {suRole === "user" && (
                          <>
                            <div className="gsauth-divider-line" />
                            <div className="gsauth-field">
                              <label>{t("login.mobileNumber", { defaultValue: "Mobile Number *" })}</label>
                              <input type="tel" value={suF.phone} onChange={e => { const d = e.target.value.replace(/\D/g, "").slice(0, 10); suSet("phone", d); }} maxLength={10} inputMode="numeric" placeholder={t("login.mobileNumberPlaceholder", { defaultValue: "10-digit mobile number" })} required />
                            </div>
                            <label style={{ marginBottom: 0 }}>{t("login.yourLocation")}</label>
                            <PincodeSelector pincode={suF.pincode} street={suF.street} onPincodeChange={v => suSet("pincode", v)} onStreetChange={v => suSet("street", v)} accentColor={suRc.color} accentLight="var(--ga-primary-bg)" accentBorder="var(--ga-primary-border)" />
                            <div className="gsauth-grid-2">
                              <div className="gsauth-field"><label>{t("login.latitude")}</label><input value={suF.lat} onChange={e => suSet("lat", e.target.value)} placeholder={t("login.latPlaceholder")} /></div>
                              <div className="gsauth-field"><label>{t("login.longitude")}</label><input value={suF.lng} onChange={e => suSet("lng", e.target.value)} placeholder={t("login.lngPlaceholder")} /></div>
                            </div>
                            <button onClick={suGetLocation} type="button" className={`gsauth-gps-btn ${suRc.role}`}>
                              <Icon name="map-pin" size={14} color={suRc.color} /> {t("login.detectGPS")}
                            </button>
                          </>
                        )}

                        {suRole === "worker" && (
                          <>
                            <div className="gsauth-divider-line" />
                            <label style={{ marginBottom: 0 }}>{t("login.workerDetails")}</label>
                            <div className="gsauth-field">
                              <label>{t("login.mobileNumber", { defaultValue: "Mobile Number *" })}</label>
                              <input type="tel" value={suF.phone} onChange={e => { const d = e.target.value.replace(/\D/g, "").slice(0, 10); suSet("phone", d); }} maxLength={10} inputMode="numeric" placeholder={t("login.phonePlaceholder", { defaultValue: "10-digit mobile number" })} required />
                            </div>
                            <div className="gsauth-field">
                              <label>
                                {t("login.aadhaarNumber", { defaultValue: "Aadhaar Number *" })}{" "}
                                <span className="gsauth-field-hint">(12 digits)</span>
                              </label>
                              <div className="gsauth-input-wrap">
                                <span className="gsauth-input-icon-left">
                                  <Icon name="shield" size={15} color="var(--ga-muted-2)" />
                                </span>
                                <input
                                  type="text"
                                  value={suF.aadhaar}
                                  onChange={e => { const d = e.target.value.replace(/\D/g, "").slice(0, 12); suSet("aadhaar", d); if (aadhaarErr) setAadhaarErr(""); }}
                                  maxLength={12}
                                  inputMode="numeric"
                                  placeholder={t("login.aadhaarPlaceholder", { defaultValue: "12-digit Aadhaar number" })}
                                  style={{ paddingLeft: 34, letterSpacing: suF.aadhaar ? 2 : 0 }}
                                />
                              </div>
                              {suF.aadhaar && suF.aadhaar.length > 0 && suF.aadhaar.length < 12 && (
                                <div className="gsauth-alert is-warn" style={{ margin: "6px 0 0", padding: "6px 10px", fontSize: 11 }}>
                                  <Icon name="alert-circle" size={11} color="var(--ga-amber)" />
                                  {t("login.aadhaarDigitsRemaining", { count: 12 - suF.aadhaar.length, defaultValue: `${12 - suF.aadhaar.length} more digits needed` })}
                                </div>
                              )}
                              {suF.aadhaar && suF.aadhaar.length === 12 && (
                                <div className="gsauth-alert is-ok" style={{ marginTop: 6, fontSize: 11 }}>
                                  <Icon name="check-circle" size={11} color="var(--ga-green)" />
                                  {t("login.aadhaarValid", { defaultValue: "Aadhaar number looks valid" })}
                                </div>
                              )}
                              {aadhaarErr && (
                                <div className="gsauth-alert is-error" style={{ margin: "6px 0 0", padding: "6px 10px", fontSize: 11 }}>
                                  <Icon name="alert-circle" size={11} color="var(--ga-red)" />
                                  {aadhaarErr}
                                </div>
                              )}
                            </div>
                            <div className="gsauth-field">
                              <label>{t("login.serviceCategory")}</label>
                              <div className="gsauth-cat-grid">
                                {categories.map(c => {
                                  const sel = String(suF.categoryId) === String(c.id);
                                  return (
                                    <button key={c.id} type="button" onClick={() => { suSet("categoryId", String(c.id)); suSet("customCategory", ""); }}
                                      className={`gsauth-cat-tile${sel ? " is-selected" : ""}`}
                                      aria-pressed={sel}
                                    >
                                      {sel && (<span className="gsauth-cat-tile-check"><Icon name="check" size={11} color="white" strokeWidth={3} /></span>)}
                                      <div className="gsauth-cat-tile-icon">
                                        <CategoryLabel name="" icon={c.icon} size={19} color={sel ? "white" : "var(--ga-muted)"} showName={false} />
                                      </div>
                                      <span className="gsauth-cat-tile-name">{t(`categoryNames.${c.name}`, { defaultValue: c.name })}</span>
                                    </button>
                                  );
                                })}
                                <button type="button" onClick={() => suSet("categoryId", "others")}
                                  className={`gsauth-cat-tile${suF.categoryId === "others" ? " is-selected" : ""}`}
                                  aria-pressed={suF.categoryId === "others"}
                                >
                                  {suF.categoryId === "others" && (<span className="gsauth-cat-tile-check"><Icon name="check" size={11} color="white" strokeWidth={3} /></span>)}
                                  <div className="gsauth-cat-tile-icon">
                                    <Icon name="layers" size={19} color={suF.categoryId === "others" ? "white" : "var(--ga-muted)"} strokeWidth={1.8} />
                                  </div>
                                  <span className="gsauth-cat-tile-name">{t("login.others")}</span>
                                </button>
                              </div>
                              {suF.categoryId === "others" && (
                                <div style={{ marginTop: 10 }}>
                                  <input value={suF.customCategory || ""} onChange={e => suSet("customCategory", e.target.value)}
                                    placeholder={t("login.customCategoryPlaceholder")} maxLength={60}
                                    autoFocus
                                  />
                                  <div style={{ fontSize: 11.5, color: "var(--ga-muted)", marginTop: 5, paddingLeft: 2 }}>
                                    {t("login.customCategoryHint")}
                                  </div>
                                </div>
                              )}
                            </div>
                            <div className="gsauth-field">
                              <label>{t("login.bio")}</label>
                              <textarea value={suF.bio} onChange={e => suSet("bio", e.target.value)} rows={2} placeholder={t("login.bioPlaceholder")} />
                            </div>
                            <div className="gsauth-divider-line" />
                            <label style={{ marginBottom: 0 }}>{t("login.yourLocation")}</label>
                            <PincodeSelector pincode={suF.pincode} street={suF.street} onPincodeChange={v => suSet("pincode", v)} onStreetChange={v => suSet("street", v)} accentColor={suRc.color} accentLight="var(--ga-worker-bg)" accentBorder="var(--ga-worker-border)" />
                            <div className="gsauth-grid-2">
                              <div className="gsauth-field"><label>{t("login.latitude")}</label><input value={suF.lat} onChange={e => suSet("lat", e.target.value)} placeholder={t("login.latPlaceholder")} /></div>
                              <div className="gsauth-field"><label>{t("login.longitude")}</label><input value={suF.lng} onChange={e => suSet("lng", e.target.value)} placeholder={t("login.lngPlaceholder")} /></div>
                            </div>
                            <button onClick={suGetLocation} type="button" className={`gsauth-gps-btn ${suRc.role}`}>
                              <Icon name="map-pin" size={14} color={suRc.color} /> {t("login.detectGPS")}
                            </button>
                            <div className="gsauth-alert is-warn">
                              <Icon name="alert-circle" size={13} color="var(--ga-amber)" />
                              <span>{t("login.adminReview")}</span>
                            </div>
                          </>
                        )}

                        <button onClick={suSubmit} disabled={suBusy} className={`gsauth-submit-btn ${suRc.role}`}>
                          {suBusy ? (<><div className="gsauth-spinner" /> {t("login.creatingAccount")}</>) : (<><Icon name="user-plus" size={15} color="white" /> {t("login.createRole", { role: suRc.label })}</>)}
                        </button>
                      </div>

                      <p className="gsauth-foot-note">
                        {t("login.alreadyHaveAccount")}{" "}
                        <button onClick={() => switchTab("signin")} className="gsauth-link-btn">{t("login.signIn")}</button>
                      </p>
                    </div>
                  )}
                </div>
              )}

            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
