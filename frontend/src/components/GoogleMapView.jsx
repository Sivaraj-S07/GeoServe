import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState, useCallback } from "react";
import { MarkerClusterer } from "@googlemaps/markerclusterer";
import { loadGoogleMaps, onGoogleMapsAuthFailure, GOOGLE_MAPS_MAP_ID } from "../utils/googleMaps";
import { workerMarkerHTML, popupHTML, haversine } from "./LeafletMapView";
import { MAP_CSS } from "./mapStyles";

/* ═══════════════════════════════════════════════════════════════════
   GoogleMapView — Google Maps JavaScript API implementation of the
   GeoServe worker map. Same props/features as the previous Leaflet map:
   clustered worker markers, info-window popups, availability filter,
   "nearby only" radius circle, GPS button, fullscreen, legend.

   Props: workers, userLocation {lat,lng}, onWorkerClick(w), center [lat,lng],
          zoom, height, className, onFatalError() (called if Google Maps
          can't load / the key is rejected, so <MapView> can fall back).
   ═══════════════════════════════════════════════════════════════════ */
const GPS_ICON = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/></svg>`;

const USER_MARKER_HTML = `
  <div style="position:relative;width:56px;height:56px">
    <div style="position:absolute;inset:0;border-radius:50%;border:3px solid rgba(37,99,235,.35);animation:gs-pulse 2s ease-out infinite"></div>
    <div style="position:absolute;inset:-8px;border-radius:50%;border:2px solid rgba(37,99,235,.15);animation:gs-pulse 2.5s ease-out infinite .5s"></div>
    <div style="position:absolute;inset:4px;border-radius:50%;background:linear-gradient(135deg,#2563eb,#7c3aed);display:flex;align-items:center;justify-content:center;border:3px solid #fff;box-shadow:0 5px 24px rgba(37,99,235,.55)">
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/></svg>
    </div>
  </div>`;

function toLatLng(c) {
  if (!c) return null;
  if (Array.isArray(c)) return { lat: Number(c[0]), lng: Number(c[1]) };
  return { lat: Number(c.lat), lng: Number(c.lng) };
}

export default function GoogleMapView({
  workers = [],
  userLocation = null,
  onWorkerClick,
  center,
  zoom = 13,
  height,
  className = "",
  onFatalError,
}) {
  const { t, i18n } = useTranslation();
  const divRef       = useRef(null);
  const containerRef = useRef(null);
  const mapRef       = useRef(null);
  const gmRef        = useRef(null);   // google.maps namespace
  const clusterRef   = useRef(null);
  const infoRef      = useRef(null);
  const markersRef   = useRef([]);
  const userMkRef    = useRef(null);
  const circleRef    = useRef(null);
  const fitListener  = useRef(null);
  const fatalRef     = useRef(onFatalError);
  fatalRef.current = onFatalError;

  const [ready,        setReady]        = useState(false);
  const [count,        setCount]        = useState({ avail: 0, total: 0 });
  const [filter,       setFilter]       = useState("all");
  const [fullscreen,   setFullscreen]   = useState(false);
  const [locating,     setLocating]     = useState(false);
  const [nearbyOnly,   setNearbyOnly]   = useState(false);
  const [locError,     setLocError]     = useState(null);
  const [liveUserLoc,  setLiveUserLoc]  = useState(userLocation);
  const [nearbyRadius, setNearbyRadius] = useState(5);

  const initialCenter =
    toLatLng(center) ||
    toLatLng(userLocation) ||
    (workers[0] ? { lat: Number(workers[0].lat), lng: Number(workers[0].lng) } : null) ||
    { lat: 13.0827, lng: 80.2707 };

  /* ── Load the API and create the map ───────────────────────────── */
  useEffect(() => {
    let cancelled = false;
    const offAuth = onGoogleMapsAuthFailure(() => { if (!cancelled) fatalRef.current?.(); });

    loadGoogleMaps()
      .then((gm) => {
        if (cancelled || !divRef.current) return;
        gmRef.current = gm;

        const map = new gm.Map(divRef.current, {
          center: initialCenter,
          zoom,
          mapId: GOOGLE_MAPS_MAP_ID,      // required for AdvancedMarkerElement
          disableDefaultUI: true,         // GeoServe draws its own zoom / GPS / fullscreen controls
          gestureHandling: "greedy",
          clickableIcons: false,
          renderingType: "RASTER",
        });
        mapRef.current  = map;
        infoRef.current = new gm.InfoWindow({ maxWidth: 270 });

        clusterRef.current = new MarkerClusterer({
          map,
          markers: [],
          renderer: {
            render: ({ count: n, position }) => {
              const size = n > 20 ? 52 : n > 10 ? 46 : 40;
              const el = document.createElement("div");
              el.className = "gs-cluster";
              el.style.cssText = `width:${size}px;height:${size}px;font-size:${size > 46 ? 16 : 14}px`;
              el.textContent = String(n);
              return new gm.marker.AdvancedMarkerElement({ position, content: el, zIndex: 500 + n });
            },
          },
        });

        // Wait for the first idle so bounds/zoom calls are reliable.
        gm.event.addListenerOnce(map, "idle", () => { if (!cancelled) setReady(true); });
      })
      .catch((err) => {
        console.warn("[GeoServe] Google Maps unavailable:", err.message);
        if (!cancelled) fatalRef.current?.(err);
      });

    return () => {
      cancelled = true;
      offAuth();
      try {
        clusterRef.current?.clearMarkers();
        markersRef.current.forEach(m => { m.map = null; });
        if (userMkRef.current) userMkRef.current.map = null;
        circleRef.current?.setMap(null);
        infoRef.current?.close();
        if (gmRef.current && mapRef.current) gmRef.current.event.clearInstanceListeners(mapRef.current);
      } catch { /* map already torn down */ }
      markersRef.current = []; userMkRef.current = null; circleRef.current = null;
      clusterRef.current = null; infoRef.current = null; mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ── Re-plot when data / filters change ────────────────────────── */
  useEffect(() => {
    if (ready) plot(workers, liveUserLoc || userLocation);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, workers, liveUserLoc, userLocation, filter, nearbyOnly, nearbyRadius, i18n.language]);

  useEffect(() => { setLiveUserLoc(userLocation); }, [userLocation]);

  /* ── GPS ───────────────────────────────────────────────────────── */
  const handleMyLocation = useCallback(() => {
    if (!navigator.geolocation) { setLocError(t("bookingPage.gpsNotSupported")); return; }
    setLocating(true); setLocError(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const loc = { lat: coords.latitude, lng: coords.longitude };
        setLiveUserLoc(loc);
        setLocating(false);
        const map = mapRef.current;
        if (map) { map.panTo(loc); map.setZoom(14); }
      },
      (err) => {
        setLocating(false);
        const msgs = {
          1: "Location access denied. Please allow location permission in your browser settings.",
          2: "Location unavailable. Check your device GPS settings.",
          3: "Location request timed out. Please try again.",
        };
        setLocError(msgs[err.code] || "Unable to get your location.");
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    );
  }, [t]);

  const handleNearbyOnly = useCallback(() => {
    const next = !nearbyOnly;
    setNearbyOnly(next);
    if (next) handleMyLocation();
  }, [nearbyOnly, handleMyLocation]);

  /* ── Fullscreen ────────────────────────────────────────────────── */
  useEffect(() => {
    if (!containerRef.current) return;
    containerRef.current.classList.toggle("gs-map-fullscreen", fullscreen);
    document.body.style.overflow = fullscreen ? "hidden" : "";
    const id = setTimeout(() => {
      if (gmRef.current && mapRef.current) gmRef.current.event.trigger(mapRef.current, "resize");
    }, 200);
    return () => { clearTimeout(id); document.body.style.overflow = ""; };
  }, [fullscreen]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape" && fullscreen) setFullscreen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  /* ── Plot markers ──────────────────────────────────────────────── */
  function plot(ws, uLoc) {
    const gm = gmRef.current, map = mapRef.current, cluster = clusterRef.current, info = infoRef.current;
    if (!gm || !map || !cluster) return;
    const { AdvancedMarkerElement } = gm.marker;

    cluster.clearMarkers();
    markersRef.current.forEach(m => { m.map = null; });
    markersRef.current = [];
    if (userMkRef.current) { userMkRef.current.map = null; userMkRef.current = null; }
    if (circleRef.current) { circleRef.current.setMap(null); circleRef.current = null; }
    if (fitListener.current) { gm.event.removeListener(fitListener.current); fitListener.current = null; }
    info?.close();

    const uPos = uLoc && Number.isFinite(Number(uLoc.lat)) && Number.isFinite(Number(uLoc.lng))
      ? { lat: Number(uLoc.lat), lng: Number(uLoc.lng) } : null;

    // "You are here" marker
    if (uPos) {
      const el = document.createElement("div");
      el.innerHTML = USER_MARKER_HTML;
      el.style.transform = "translateY(50%)";
      const um = new AdvancedMarkerElement({ map, position: uPos, content: el, zIndex: 1000, gmpClickable: true });
      um.addListener("click", () => {
        info.setContent(`
          <div style="font-family:'Inter',sans-serif;padding:2px 0">
            <div style="font-weight:800;font-size:14px;color:#1e293b">📍 Your Location</div>
            <div style="font-size:12px;color:#64748b;margin-top:3px">Finding workers near you</div>
            <div style="font-size:11px;color:#94a3b8;margin-top:2px">${uPos.lat.toFixed(4)}, ${uPos.lng.toFixed(4)}</div>
          </div>`);
        info.open({ map, anchor: um });
      });
      userMkRef.current = um;

      if (nearbyOnly) {
        circleRef.current = new gm.Circle({
          map, center: uPos, radius: nearbyRadius * 1000,
          strokeColor: "#2563eb", strokeOpacity: 0.5, strokeWeight: 2,
          fillColor: "#3b82f6", fillOpacity: 0.08, clickable: false,
        });
      }
    }

    // Filter workers
    const withCoords = ws.filter(w => Number.isFinite(Number(w.lat)) && Number.isFinite(Number(w.lng)));
    let visible = filter === "available" ? withCoords.filter(w => w.availability !== false) : withCoords;
    if (nearbyOnly && uPos) {
      visible = visible.filter(w => haversine(uPos.lat, uPos.lng, Number(w.lat), Number(w.lng)) <= nearbyRadius);
    }

    let availCount = 0;
    const markers = visible.map((w) => {
      if (w.availability !== false) availCount++;
      const el = document.createElement("div");
      el.innerHTML = `<div style="position:relative">${workerMarkerHTML(w, i18n.language)}</div>`;
      el.style.transform = "translateY(50%)";
      const mk = new AdvancedMarkerElement({
        position: { lat: Number(w.lat), lng: Number(w.lng) },
        content: el, gmpClickable: true, title: w.name || "",
      });
      mk.addListener("click", () => {
        info.setContent(popupHTML(w, i18n.language));
        info.open({ map, anchor: mk });
        if (onWorkerClick) onWorkerClick(w);
      });
      return mk;
    });
    markersRef.current = markers;
    cluster.addMarkers(markers);
    setCount({ avail: availCount, total: ws.length });

    window.__gsView = (id) => {
      const w = ws.find(x => x.id === id);
      if (w && onWorkerClick) onWorkerClick(w);
    };

    // Auto-fit (never zoom in past 14, like the previous map)
    const bounds = new gm.LatLngBounds();
    markers.forEach(m => bounds.extend(m.position));
    if (uPos) bounds.extend(uPos);
    if (nearbyOnly && uPos && circleRef.current) {
      const cb = circleRef.current.getBounds();
      if (cb) bounds.union(cb);
    }
    if (!bounds.isEmpty()) {
      fitListener.current = gm.event.addListenerOnce(map, "idle", () => {
        if ((map.getZoom() || 0) > 14) map.setZoom(14);
      });
      map.fitBounds(bounds, 60);
    } else if (uPos) {
      map.panTo(uPos); map.setZoom(13);
    }
  }

  /* ── Render ────────────────────────────────────────────────────── */
  const containerStyle = { position: "relative", width: "100%", height: height || "100%" };
  const zoomBy = (d) => { const m = mapRef.current; if (m) m.setZoom((m.getZoom() || zoom) + d); };

  return (
    <div ref={containerRef} className={`gs-map-wrapper ${className}`} style={containerStyle}>
      <div ref={divRef} style={{ width: "100%", height: "100%", minHeight: 400, display: "block" }} />

      {locError && (
        <div className="gs-map-error-toast">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
          <span>{locError}</span>
          <button onClick={() => setLocError(null)} aria-label="Dismiss">✕</button>
        </div>
      )}

      {ready && (
        <>
          <div className="gs-map-top-left">
            <div className="gs-map-badge">
              <span className="gs-map-badge-dot" />
              {count.avail} available · {count.total} total
            </div>
            <button
              onClick={() => setFilter(f => (f === "all" ? "available" : "all"))}
              className={`gs-map-chip ${filter === "available" ? "active" : ""}`}
            >
              {filter === "available" ? "✓ Available" : "All Workers"}
            </button>
            <button
              onClick={handleNearbyOnly}
              className={`gs-map-chip ${nearbyOnly ? "nearby-active" : ""}`}
              title={`Show workers within ${nearbyRadius} km`}
            >
              {nearbyOnly ? `📍 ≤${nearbyRadius} km` : "Nearby Only"}
            </button>
            {nearbyOnly && (
              <div className="gs-map-radius-ctrl">
                <button onClick={() => setNearbyRadius(r => Math.max(1, r - 1))}>−</button>
                <span>{nearbyRadius} km</span>
                <button onClick={() => setNearbyRadius(r => Math.min(50, r + 1))}>+</button>
              </div>
            )}
          </div>

          <div className="gs-map-top-right">
            <button
              onClick={() => setFullscreen(f => !f)}
              className="gs-map-action-btn"
              title={fullscreen ? "Exit Fullscreen (Esc)" : "Fullscreen Map"}
            >
              {fullscreen
                ? <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"/></svg>
                : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>}
            </button>
          </div>

          {fullscreen && (
            <div className="gs-map-fullscreen-hint">Press <kbd>Esc</kbd> to exit fullscreen</div>
          )}

          <div className="gs-map-legend">
            {[
              { bg: "linear-gradient(135deg,#10b981,#059669)", label: "Available" },
              { bg: "linear-gradient(135deg,#94a3b8,#64748b)", label: "Unavailable" },
              { bg: "linear-gradient(135deg,#2563eb,#7c3aed)", label: "You" },
            ].map(({ bg, label }) => (
              <div key={label} style={{ display: "flex", alignItems: "center", gap: 7 }}>
                <div style={{ width: 12, height: 12, borderRadius: "50%", background: bg, border: "2px solid #fff", boxShadow: "0 1px 4px rgba(0,0,0,.15)", flexShrink: 0 }} />
                <span>{label}</span>
              </div>
            ))}
          </div>

          <div className="gs-gm-controls">
            <button
              className={`gs-loc-ctrl-btn ${locating ? "locating" : ""}`}
              onClick={handleMyLocation}
              disabled={locating}
              title="Go to my location"
              aria-label="Go to my location"
            >
              {locating ? <span className="gs-loc-spinner" /> : <span dangerouslySetInnerHTML={{ __html: GPS_ICON }} />}
            </button>
            <div className="gs-gm-zoom">
              <button onClick={() => zoomBy(1)}  aria-label="Zoom in">+</button>
              <button onClick={() => zoomBy(-1)} aria-label="Zoom out">−</button>
            </div>
          </div>
        </>
      )}

      {!ready && (
        <div className="gs-map-loading">
          <div className="gs-map-loading-inner">
            <div className="gs-map-loading-ring" />
            <p>Loading map…</p>
          </div>
        </div>
      )}

      <style>{MAP_CSS}</style>
    </div>
  );
}
