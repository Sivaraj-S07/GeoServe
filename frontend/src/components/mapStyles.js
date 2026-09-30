/* Shared overlay styles for the Google Maps view (badges, chips, legend, controls). */
export const MAP_CSS = `
/* ── Keyframes ── */

        @keyframes gs-pulse {
          0%   { transform:scale(1); opacity:.9; }
          70%  { transform:scale(1.9); opacity:0; }
          100% { transform:scale(1); opacity:0; }
        }
        @keyframes gs-spin {
          to { transform: rotate(360deg); }
        }
        @keyframes gs-fade-in {
          from { opacity:0; transform:translateY(-6px); }
          to   { opacity:1; transform:translateY(0); }
        }

/* ── Wrapper & fullscreen ── */

        .gs-map-wrapper { position:relative; width:100%; height:100%; }
        .gs-map-fullscreen {
          position:fixed !important;
          inset:0 !important;
          z-index:99999 !important;
          border-radius:0 !important;
          height:100dvh !important;
          width:100vw !important;
        }

/* ── GPS Location button — Leaflet control, sits above zoom ── */

        .gs-loc-ctrl-btn {
          width:44px; height:44px;
          background:linear-gradient(135deg,#2563eb,#7c3aed);
          color:#fff; border:none; border-radius:14px;
          box-shadow:0 4px 18px rgba(37,99,235,.45);
          cursor:pointer;
          display:flex; align-items:center; justify-content:center;
          transition:transform .18s cubic-bezier(.34,1.56,.64,1), box-shadow .18s, opacity .15s;
          margin:0 !important;
        }
        .gs-loc-ctrl-btn:hover {
          transform:scale(1.08);
          box-shadow:0 6px 24px rgba(37,99,235,.55);
        }
        .gs-loc-ctrl-btn:active { transform:scale(.94); }
        .gs-loc-ctrl-btn:disabled { opacity:.65; cursor:not-allowed; transform:none; }
        .gs-loc-ctrl-btn svg { display:block; }

/* ── Spinner inside GPS button ── */

        .gs-loc-spinner {
          width:20px; height:20px; border-radius:50%;
          border:2.5px solid rgba(255,255,255,.35);
          border-top-color:#fff;
          animation:gs-spin .75s linear infinite;
          display:block;
        }


/* ── Overlay controls ── */

        .gs-map-top-left {
          position:absolute; top:14px; left:14px; z-index:1000;
          display:flex; gap:8px; flex-wrap:wrap; align-items:center;
          animation:gs-fade-in .25s ease;
        }
        .gs-map-top-right {
          position:absolute; top:14px; right:14px; z-index:1000;
          display:flex; gap:7px;
          animation:gs-fade-in .25s ease;
        }

/* ── Badge ── */

        .gs-map-badge {
          background:rgba(255,255,255,.96); backdrop-filter:blur(12px);
          border-radius:99px; padding:7px 13px;
          font-size:12px; font-weight:700; font-family:'Inter',sans-serif;
          color:#1e293b; box-shadow:0 3px 16px rgba(0,0,0,.14);
          display:flex; align-items:center; gap:7px;
          border:1px solid rgba(255,255,255,.8);
          white-space:nowrap;
        }
        .gs-map-badge-dot {
          width:8px; height:8px; border-radius:50%;
          background:#10b981; flex-shrink:0;
          box-shadow:0 0 0 2.5px rgba(16,185,129,.25);
        }

/* ── Chips ── */

        .gs-map-chip {
          background:rgba(255,255,255,.96); backdrop-filter:blur(12px);
          border-radius:99px; padding:7px 13px;
          font-size:12px; font-weight:700; font-family:'Inter',sans-serif;
          color:#374151; border:1px solid rgba(255,255,255,.8);
          box-shadow:0 3px 16px rgba(0,0,0,.14); cursor:pointer;
          display:flex; align-items:center; gap:6px;
          transition:all .18s; white-space:nowrap;
        }
        .gs-map-chip:hover { background:#eff6ff; color:#2563eb; border-color:#bfdbfe; }
        .gs-map-chip.active {
          background:rgba(16,185,129,.92); color:#fff;
          border-color:rgba(16,185,129,.6);
        }
        .gs-map-chip.nearby-active {
          background:rgba(37,99,235,.9); color:#fff;
          border-color:rgba(37,99,235,.6);
        }

/* ── Radius stepper ── */

        .gs-map-radius-ctrl {
          background:rgba(255,255,255,.96); backdrop-filter:blur(12px);
          border-radius:99px; padding:4px 5px;
          display:flex; align-items:center; gap:6px;
          box-shadow:0 3px 16px rgba(0,0,0,.14);
          border:1px solid rgba(255,255,255,.8);
          font-family:'Inter',sans-serif;
        }
        .gs-map-radius-ctrl button {
          width:28px; height:28px; border-radius:50%;
          background:rgba(37,99,235,.1); border:none;
          color:#2563eb; font-weight:800; font-size:16px;
          cursor:pointer; display:flex; align-items:center; justify-content:center;
          transition:background .15s;
        }
        .gs-map-radius-ctrl button:hover { background:rgba(37,99,235,.22); }
        .gs-map-radius-ctrl span {
          font-size:12px; font-weight:700; color:#1e293b; white-space:nowrap; min-width:36px; text-align:center;
        }

/* ── Action buttons (top-right) ── */

        .gs-map-action-btn {
          width:38px; height:38px;
          background:rgba(255,255,255,.96); backdrop-filter:blur(12px);
          border:1px solid rgba(255,255,255,.8); border-radius:12px;
          box-shadow:0 3px 16px rgba(0,0,0,.14);
          cursor:pointer; color:#374151;
          display:flex; align-items:center; justify-content:center;
          transition:all .18s;
        }
        .gs-map-action-btn:hover { background:#eff6ff; color:#2563eb; border-color:#bfdbfe; }

/* ── Legend ── */

        .gs-map-legend {
          position:absolute; bottom:54px; left:14px; z-index:1000;
          background:rgba(255,255,255,.96); backdrop-filter:blur(12px);
          border-radius:12px; padding:10px 14px;
          font-size:11px; font-family:'Inter',sans-serif;
          box-shadow:0 3px 16px rgba(0,0,0,.13);
          border:1px solid rgba(255,255,255,.8);
          display:flex; flex-direction:column; gap:6px;
          color:#374151; font-weight:600;
        }

/* ── Loading overlay ── */

        .gs-map-loading {
          position:absolute; inset:0; z-index:2000;
          background:rgba(248,250,252,.92); backdrop-filter:blur(8px);
          display:flex; align-items:center; justify-content:center;
          border-radius:inherit;
        }
        .gs-map-loading-inner {
          display:flex; flex-direction:column; align-items:center; gap:14px;
          font-family:'Inter',sans-serif; font-size:13px; color:#64748b; font-weight:600;
        }
        .gs-map-loading-ring {
          width:40px; height:40px; border-radius:50%;
          border:3.5px solid #e2e8f0; border-top-color:#2563eb;
          animation:gs-spin 1s linear infinite;
        }

/* ── Error toast ── */

        .gs-map-error-toast {
          position:absolute; top:14px; left:50%; transform:translateX(-50%);
          z-index:2000; background:#fff; border:1.5px solid #fca5a5;
          border-radius:12px; padding:10px 14px;
          display:flex; align-items:center; gap:10px;
          font-family:'Inter',sans-serif; font-size:13px; font-weight:600; color:#b91c1c;
          box-shadow:0 6px 24px rgba(185,28,28,.16);
          animation:gs-fade-in .25s ease; max-width:320px; white-space:normal;
        }
        .gs-map-error-toast button {
          background:none; border:none; color:#b91c1c; cursor:pointer;
          font-size:16px; line-height:1; margin-left:6px; flex-shrink:0;
          padding:0 4px;
        }

/* ── Fullscreen hint ── */

        .gs-map-fullscreen-hint {
          position:absolute; bottom:16px; left:50%; transform:translateX(-50%);
          z-index:1000; background:rgba(15,23,42,.75); backdrop-filter:blur(10px);
          color:#fff; border-radius:99px; padding:7px 16px;
          font-size:12px; font-family:'Inter',sans-serif; font-weight:600;
          white-space:nowrap; box-shadow:0 4px 16px rgba(0,0,0,.2);
          animation:gs-fade-in .25s ease;
        }
        .gs-map-fullscreen-hint kbd {
          background:rgba(255,255,255,.2); border-radius:5px;
          padding:1px 7px; font-size:11px; font-family:'JetBrains Mono',monospace;
          margin:0 3px;
        }

/* ── Responsive ── */

        @media (max-width:480px) {
          .gs-map-badge { font-size:11px; padding:6px 10px; }
          .gs-map-chip  { font-size:11px; padding:6px 10px; }
          .gs-map-top-left { top:10px; left:10px; gap:6px; }
          .gs-map-top-right { top:10px; right:10px; gap:6px; }
          .gs-map-action-btn { width:34px; height:34px; border-radius:10px; }
          .gs-loc-ctrl-btn { width:40px; height:40px; border-radius:12px; }
          .gs-map-legend { bottom:50px; left:10px; font-size:10.5px; padding:8px 11px; }
        }

/* ── Google Maps: bottom-right control column (GPS + zoom) ── */
.gs-gm-controls {
  position:absolute; right:14px; bottom:24px; z-index:1000;
  display:flex; flex-direction:column; align-items:flex-end; gap:10px;
}
.gs-gm-zoom {
  display:flex; flex-direction:column; border-radius:14px; overflow:hidden;
  box-shadow:0 3px 16px rgba(0,0,0,.15);
}
.gs-gm-zoom button {
  width:44px; height:44px; font-size:20px; font-weight:700; color:#1e293b;
  background:rgba(255,255,255,.97); border:none; cursor:pointer;
  transition:background .15s, color .15s;
}
.gs-gm-zoom button + button { border-top:1px solid #e2e8f0; }
.gs-gm-zoom button:hover { background:#eff6ff; color:#2563eb; }

/* ── Cluster icon ── */
.gs-cluster {
  background: linear-gradient(135deg,#2563eb,#7c3aed);
  color:#fff; font-weight:800; font-family:'Inter',sans-serif;
  border-radius:50%; display:flex; align-items:center; justify-content:center;
  border:3px solid #fff;
  box-shadow:0 4px 18px rgba(37,99,235,.45);
}

/* ── Google InfoWindow polish ── */
.gm-style .gm-style-iw-c { border-radius:18px !important; padding:14px 16px !important; box-shadow:0 12px 44px rgba(0,0,0,.18) !important; }
.gm-style .gm-style-iw-d { overflow:auto !important; }
@media (max-width:480px) {
  .gs-gm-controls { right:10px; bottom:18px; gap:8px; }
  .gs-gm-zoom button { width:40px; height:40px; }
}
`;
