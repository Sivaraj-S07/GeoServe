/**
 * src/socket.js — Socket.IO client singleton
 *
 * Used for real-time push of the mutual booking-cancellation workflow and
 * worker job-completion events. Kept separate from the existing SSE-based
 * useNotifications hook (which continues to drive new_booking/booking_update/
 * message toasts + badges exactly as before) so neither system interferes
 * with the other.
 */
import { io } from "socket.io-client";

const API_URL = import.meta.env.VITE_API_URL || "/api";
// Socket.IO needs the server ROOT (no trailing /api) — VITE_API_URL in
// production is set to e.g. "https://your-backend.onrender.com/api".
const SOCKET_URL = API_URL.replace(/\/api\/?$/, "") || undefined;

let socket = null;

export function getSocket() {
  const token = localStorage.getItem("gs_token");
  if (!token) return null;

  if (socket && socket.connected) return socket;

  if (!socket) {
    socket = io(SOCKET_URL, {
      path: "/socket.io",
      auth: { token },
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
      autoConnect: false,
    });
  }

  // Refresh the auth token in case it changed (re-login) since the socket
  // instance was first created.
  socket.auth = { token };
  if (!socket.connected) socket.connect();
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
