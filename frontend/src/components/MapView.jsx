import { useState } from "react";
import GoogleMapView from "./GoogleMapView";
import LeafletMapView from "./LeafletMapView";
import { hasGoogleMapsKey } from "../utils/googleMaps";

/**
 * MapView — the single map component used across GeoServe.
 *
 * Renders Google Maps when VITE_GOOGLE_MAPS_API_KEY is configured. If the key is
 * missing, invalid, restricted for this domain, or Google's script can't load,
 * it transparently falls back to the previous keyless Leaflet/OpenStreetMap
 * map — so the map is never broken and no errors reach the user.
 */
export default function MapView(props) {
  const [googleFailed, setGoogleFailed] = useState(false);

  if (!hasGoogleMapsKey() || googleFailed) return <LeafletMapView {...props} />;
  return <GoogleMapView {...props} onFatalError={() => setGoogleFailed(true)} />;
}
