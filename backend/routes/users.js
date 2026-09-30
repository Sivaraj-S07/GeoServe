/**
 * routes/users.js — PostgreSQL version
 */
const express = require("express");
const router  = express.Router();
const multer  = require("multer");
const pool    = require("../db/pool");
const { requireRole } = require("../middleware/role");
const { verifyToken }  = require("../middleware/auth");
const { uploadBuffer } = require("../services/cloudinaryStore");

// Avatars are read into memory (multer memoryStorage — never written to
// local disk) and uploaded straight to Cloudinary; only the resulting
// secure URL (a small TEXT value) is ever persisted in Postgres.
const avatarFileFilter = (_req, file, cb) => {
  const ok = ["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif"];
  ok.includes(file.mimetype) ? cb(null, true) : cb(new Error("Only PNG, JPG, WEBP or GIF images are allowed"));
};
const uploadAvatar = multer({ storage: multer.memoryStorage(), fileFilter: avatarFileFilter, limits: { fileSize: 5 * 1024 * 1024 } });

/* POST /api/users/upload-avatar — any authenticated user (user/worker/admin).
   Uploads a profile/work photo straight to Cloudinary and returns its URL;
   the caller then saves that URL string on the relevant record. */
router.post("/upload-avatar", verifyToken, (req, res) => {
  uploadAvatar.single("avatar")(req, res, async err => {
    if (err) return res.status(400).json({ error: err.message || "Upload failed" });
    if (!req.file) return res.status(400).json({ error: "No file uploaded" });
    try {
      const { url } = await uploadBuffer(req.file.buffer, {
        folder: "geoserve/avatars",
        resourceType: "image",
      });
      res.status(201).json({ url });
    } catch (e) {
      console.error("[users/upload-avatar]", e.message);
      res.status(500).json({ error: e.message.includes("Cloudinary is not configured") ? e.message : "Failed to store image" });
    }
  });
});

const ONLINE_MS = 5 * 60 * 1000;

function isOnline(lastSeenAt) {
  if (!lastSeenAt) return false;
  return Date.now() - new Date(lastSeenAt).getTime() < ONLINE_MS;
}

function safe(u) {
  return {
    id: Number(u.id),
    // Always expose English name in both `name` and `nameEn` for consistent display.
    name: u.name_en || u.name || "",
    nameEn: u.name_en || u.name || "",
    email: u.email, role: u.role,
    avatar: u.avatar||"", lat: Number(u.lat), lng: Number(u.lng),
    pincode: u.pincode||"", street: u.street||"", phone: u.phone||"",
    referralCode: u.referral_code||"", loyaltyPoints: u.loyalty_points||0,
    createdAt: u.created_at, lastSeenAt: u.last_seen_at||null,
    isOnline: isOnline(u.last_seen_at),
  };
}

/* GET /api/users — admin only, role===user only */
router.get("/", requireRole("admin"), async (_req, res) => {
  try {
    const { rows } = await pool.query("SELECT * FROM users WHERE role='user' ORDER BY created_at DESC");
    res.json(rows.map(safe));
  } catch(err) {
    console.error("[users/]", err.message);
    res.status(500).json({ error:"Internal server error" });
  }
});

/* GET /api/users/stats */
router.get("/stats", requireRole("admin"), async (_req, res) => {
  try {
    const { rows } = await pool.query("SELECT role,last_seen_at FROM users");
    const total         = rows.length;
    const admins        = rows.filter(u=>u.role==="admin").length;
    const workers       = rows.filter(u=>u.role==="worker").length;
    const users         = rows.filter(u=>u.role==="user").length;
    const onlineUsers   = rows.filter(u=>u.role==="user"  && isOnline(u.last_seen_at)).length;
    const onlineWorkers = rows.filter(u=>u.role==="worker"&& isOnline(u.last_seen_at)).length;
    res.json({ total,admins,workers,users,onlineUsers,onlineWorkers });
  } catch(err) {
    console.error("[users/stats]", err.message);
    res.status(500).json({ error:"Internal server error" });
  }
});

/* GET /api/users/online-activity */
router.get("/online-activity", requireRole("admin"), async (_req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT * FROM users WHERE role!='admin' ORDER BY last_seen_at DESC NULLS LAST"
    );
    res.json(rows.filter(u=>isOnline(u.last_seen_at)).map(safe));
  } catch(err) {
    console.error("[users/online-activity]", err.message);
    res.status(500).json({ error:"Internal server error" });
  }
});

/* DELETE /api/users/:id */
router.delete("/:id", requireRole("admin"), async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (id === req.user.id) return res.status(400).json({ error:"Cannot delete yourself" });
    const { rowCount } = await pool.query("DELETE FROM users WHERE id=$1", [id]);
    if (!rowCount) return res.status(404).json({ error:"User not found" });
    res.json({ message:"User deleted" });
  } catch(err) {
    console.error("[users/delete]", err.message);
    res.status(500).json({ error:"Internal server error" });
  }
});

module.exports = router;
