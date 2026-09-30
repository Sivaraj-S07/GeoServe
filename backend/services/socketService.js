/**
 * services/socketService.js
 *
 * Socket.IO real-time layer used for the mutual booking-cancellation
 * workflow and worker job-completion notifications.
 *
 * Design:
 *  - JWT is verified on the handshake (same secret/algorithm as REST auth).
 *  - Every authenticated socket joins a room keyed the same way the existing
 *    SSE hub keys its subscribers: `${role}:${userId}` (e.g. "user:42",
 *    "worker:7"), plus the "admin" room for admin users. This keeps the two
 *    real-time channels consistent and easy to reason about.
 *  - `emitToRoom` is attached to app.locals so route handlers can fire
 *    events without importing socket.io directly.
 */

"use strict";

const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");
const { SECRET } = require("../middleware/auth");

function initSocket(httpServer, { isAllowedOrigin } = {}) {
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, cb) => {
        if (!isAllowedOrigin || isAllowedOrigin(origin)) return cb(null, true);
        cb(new Error("Not allowed by CORS"));
      },
      credentials: true,
    },
    path: "/socket.io",
  });

  // ── Handshake auth ──────────────────────────────────────────────────────
  io.use((socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization || "").replace(/^Bearer\s+/i, "") ||
        socket.handshake.query?.token;

      if (!token) return next(new Error("Authentication required"));

      const decoded = jwt.verify(token, SECRET, { algorithms: ["HS256"] });
      socket.user = { ...decoded, id: Number(decoded.id) };
      next();
    } catch {
      next(new Error("Invalid or expired token"));
    }
  });

  io.on("connection", (socket) => {
    const { role, id } = socket.user || {};
    if (!role || !id) return socket.disconnect(true);

    const room = `${role}:${id}`;
    socket.join(room);
    if (role === "admin") socket.join("admin");

    socket.on("disconnect", () => { /* room membership cleaned up automatically */ });
  });

  return io;
}

/**
 * Emit an event to a room. Safe no-op if io hasn't been initialized yet
 * (e.g. during tests) — callers should still function without real-time
 * push since the REST responses always carry the authoritative state.
 */
function makeEmitter(io) {
  return function emitToRoom(room, event, payload) {
    try {
      if (io) io.to(room).emit(event, payload);
    } catch (err) {
      console.warn("[socketService] emitToRoom failed:", err.message);
    }
  };
}

module.exports = { initSocket, makeEmitter };
