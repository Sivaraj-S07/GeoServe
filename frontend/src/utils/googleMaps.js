/**
 * utils/googleMaps.js — loads the Google Maps JavaScript API exactly once.
 *
 * Configure in frontend/.env (see .env.example):
 *   VITE_GOOGLE_MAPS_API_KEY   your browser key (Maps JavaScript API enabled)
 *   VITE_GOOGLE_MAPS_MAP_ID    optional Cloud Map ID; "DEMO_MAP_ID" works for dev
 *
 * The rest of the app never touches `window.google` directly — it calls
 * loadGoogleMaps() and gets back the `google.maps` namespace (or a rejected
 * promise, which <MapView> turns into an automatic fallback to the built-in
 * Leaflet map, so the UI never shows a broken/grey map).
 */
export const GOOGLE_MAPS_KEY    = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "").trim();
export const GOOGLE_MAPS_MAP_ID = (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || "DEMO_MAP_ID").trim();

/** A real key looks like AIza… ; reject empty values and .env.example placeholders. */
export function hasGoogleMapsKey() {
  return GOOGLE_MAPS_KEY.length > 20 && /^AIza[0-9A-Za-z_-]+$/.test(GOOGLE_MAPS_KEY);
}

let loadPromise = null;
let authFailed  = false;
const authListeners = new Set();

/** Subscribe to key/billing/referrer errors reported asynchronously by Google. */
export function onGoogleMapsAuthFailure(fn) {
  if (authFailed) { fn(); return () => {}; }
  authListeners.add(fn);
  return () => authListeners.delete(fn);
}

// Google calls this global when the key is invalid, restricted for this origin,
// or the Maps JavaScript API is not enabled/billed for the project.
if (typeof window !== "undefined") {
  window.gm_authFailure = () => {
    authFailed = true;
    console.warn("[GeoServe] Google Maps rejected the API key — falling back to the built-in map. " +
      "Check VITE_GOOGLE_MAPS_API_KEY, that 'Maps JavaScript API' is enabled, billing is on, and the key's HTTP-referrer restrictions include this site.");
    authListeners.forEach(fn => { try { fn(); } catch { /* ignore */ } });
  };
}

export function loadGoogleMaps() {
  if (!hasGoogleMapsKey()) return Promise.reject(new Error("VITE_GOOGLE_MAPS_API_KEY is not set"));
  if (authFailed)          return Promise.reject(new Error("Google Maps API key was rejected"));
  if (loadPromise)         return loadPromise;

  loadPromise = new Promise((resolve, reject) => {
    if (window.google?.maps?.importLibrary) { resolve(window.google.maps); return; }

    const cbName = "__gsGoogleMapsReady";
    window[cbName] = () => resolve(window.google.maps);

    const s = document.createElement("script");
    s.async = true; s.defer = true;
    s.src = "https://maps.googleapis.com/maps/api/js" +
      `?key=${encodeURIComponent(GOOGLE_MAPS_KEY)}` +
      "&v=weekly&loading=async&libraries=marker&callback=" + cbName;
    s.onerror = () => { loadPromise = null; reject(new Error("Failed to load the Google Maps script")); };
    document.head.appendChild(s);
  }).then(async (maps) => {
    await Promise.all([maps.importLibrary("maps"), maps.importLibrary("marker")]);
    return maps;
  });

  return loadPromise;
}
