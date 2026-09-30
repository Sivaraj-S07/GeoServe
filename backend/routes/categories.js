/**
 * routes/categories.js — PostgreSQL version
 */
const express = require("express");
const router  = express.Router();
const multer  = require("multer");
const pool    = require("../db/pool");
const { requireRole } = require("../middleware/role");
const { deleteImage } = require("../services/imageStore");
const { uploadBuffer, deleteByUrl } = require("../services/cloudinaryStore");

/** Validates a hex color string like #2563eb or #fff. Empty/null/undefined are allowed (means "use automatic theme"). */
function isValidBannerColor(value) {
  if (value === null || value === undefined || value === "") return true;
  return typeof value === "string" && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value.trim());
}
/** Normalizes a banner color: trims, lowercases, returns null for empty (so DB stores NULL = "automatic theme"). */
function normalizeBannerColor(value) {
  if (value === null || value === undefined) return null;
  const v = String(value).trim();
  return v === "" ? null : v.toLowerCase();
}

// Images are read into memory (multer memoryStorage — never written to local
// disk) and uploaded straight to Cloudinary; only the resulting secure URL
// (a small TEXT value) is stored in PostgreSQL. This keeps the database
// free of binary blobs entirely, which keeps both storage size and compute
// usage minimal.
const iconFileFilter = (_req, file, cb) => {
  const ok=["image/png","image/jpeg","image/jpg","image/svg+xml","image/webp","image/gif"];
  ok.includes(file.mimetype) ? cb(null,true) : cb(new Error("Only PNG,JPG,SVG,WEBP or GIF allowed"));
};
const uploadIcon = multer({ storage: multer.memoryStorage(), fileFilter:iconFileFilter, limits:{fileSize:2*1024*1024} });

// ── Public categories cache ─────────────────────────────────────────────────
// GET / is public and hit on nearly every page load (home screen, booking
// forms, filters). Categories change only when an admin edits them, so a
// short TTL cache eliminates that repeated SELECT without ever serving stale
// data for more than a few seconds — and writes below clear it immediately,
// so admin edits still show up right away for the admin's own next request.
let _catCache = { data: null, expires: 0 };
const CAT_CACHE_TTL_MS = 60_000;
function invalidateCategoriesCache() { _catCache = { data: null, expires: 0 }; }

/* POST /api/categories/upload-icon */
router.post("/upload-icon", requireRole("admin"), (req, res) => {
  uploadIcon.single("icon")(req, res, async err => {
    if (err) return res.status(400).json({ error:err.message||"Upload failed" });
    if (!req.file) return res.status(400).json({ error:"No file uploaded" });
    try {
      const { url } = await uploadBuffer(req.file.buffer, {
        folder: "geoserve/category-icons",
        resourceType: "image",
      });
      res.status(201).json({ url });
    } catch (e) {
      console.error("[categories/upload-icon]", e.message);
      res.status(500).json({ error: e.message.includes("Cloudinary is not configured") ? e.message : "Failed to store image" });
    }
  });
});

/* GET /api/categories — public */
router.get("/", async (_req, res) => {
  try {
    if (_catCache.data && _catCache.expires > Date.now()) {
      return res.json(_catCache.data);
    }
    const { rows } = await pool.query("SELECT * FROM categories WHERE enabled=true ORDER BY id");
    const data = rows.map(c=>({
      id:Number(c.id), name:c.name, icon:c.icon,
      iconType:c.icon_type, bannerColor:c.banner_color, enabled:c.enabled, custom:c.custom,
    }));
    _catCache = { data, expires: Date.now() + CAT_CACHE_TTL_MS };
    res.json(data);
  } catch(err) {
    res.status(500).json({ error:"Internal server error" });
  }
});

/* GET /api/categories/all — admin */
router.get("/all", requireRole("admin"), async (_req, res) => {
  try {
    const { rows } = await pool.query("SELECT * FROM categories ORDER BY id");
    res.json(rows.map(c=>({
      id:Number(c.id), name:c.name, icon:c.icon,
      iconType:c.icon_type, bannerColor:c.banner_color, enabled:c.enabled, custom:c.custom,
    })));
  } catch(err) {
    res.status(500).json({ error:"Internal server error" });
  }
});

/* POST /api/categories */
router.post("/", requireRole("admin"), async (req, res) => {
  try {
    const { name, icon, iconType, bannerColor } = req.body;
    if (!name||!name.trim()) return res.status(400).json({ error:"Name is required" });
    if (!isValidBannerColor(bannerColor)) return res.status(400).json({ error:"Banner color must be a valid hex color (e.g. #2563eb)" });
    const { rows:dup } = await pool.query("SELECT id FROM categories WHERE LOWER(name)=$1",[name.trim().toLowerCase()]);
    if (dup.length) return res.status(409).json({ error:"Category with this name already exists" });
    const id = Date.now();
    const { rows } = await pool.query(
      `INSERT INTO categories(id,name,icon,icon_type,banner_color,enabled,custom)
       VALUES($1,$2,$3,$4,$5,true,false) RETURNING *`,
      [id, name.trim(), icon||"cat-default", iconType==="image"?"image":"preset", normalizeBannerColor(bannerColor)]
    );
    const c = rows[0];
    invalidateCategoriesCache();
    res.status(201).json({ id:Number(c.id),name:c.name,icon:c.icon,iconType:c.icon_type,bannerColor:c.banner_color,enabled:c.enabled,custom:c.custom });
  } catch(err) {
    console.error("[categories/post]",err.message);
    res.status(500).json({ error:"Internal server error" });
  }
});

/* PUT /api/categories/:id */
router.put("/:id", requireRole("admin"), async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { rows:existing } = await pool.query("SELECT * FROM categories WHERE id=$1",[id]);
    if (!existing.length) return res.status(404).json({ error:"Category not found" });
    const { name, icon, iconType, bannerColor, enabled, custom } = req.body;
    if (name) {
      const { rows:dup } = await pool.query("SELECT id FROM categories WHERE LOWER(name)=$1 AND id!=$2",[name.trim().toLowerCase(),id]);
      if (dup.length) return res.status(409).json({ error:"Another category with this name already exists" });
    }
    if (bannerColor !== undefined && !isValidBannerColor(bannerColor)) {
      return res.status(400).json({ error:"Banner color must be a valid hex color (e.g. #2563eb)" });
    }
    const c = existing[0];
    const newName    = name ? name.trim() : c.name;
    const newIcon    = icon !== undefined ? icon : c.icon;
    const newEnabled = enabled !== undefined ? enabled : c.enabled;
    const newCustom  = custom  !== undefined ? custom  : c.custom;
    const newBannerColor = bannerColor !== undefined ? normalizeBannerColor(bannerColor) : c.banner_color;
    // Derive iconType from icon URL if not provided
    let newIconType = iconType !== undefined ? iconType : c.icon_type;
    if (icon !== undefined) {
      const looksLikeImage = typeof newIcon==="string" &&
        (newIcon.startsWith("/uploads/")||newIcon.startsWith("http")||newIcon.startsWith("data:"));
      newIconType = looksLikeImage ? "image" : "preset";
    }
    const { rows:updated } = await pool.query(
      `UPDATE categories SET name=$1,icon=$2,icon_type=$3,banner_color=$4,enabled=$5,custom=$6 WHERE id=$7 RETURNING *`,
      [newName,newIcon,newIconType,newBannerColor,newEnabled,newCustom,id]
    );
    const r = updated[0];
    invalidateCategoriesCache();

    // Clean up the old Cloudinary asset if the icon was replaced with a
    // different image (or swapped back to a preset icon) — otherwise it
    // stays orphaned in Cloudinary storage forever.
    if (icon !== undefined && c.icon !== newIcon && c.icon_type === "image" && typeof c.icon === "string") {
      if (c.icon.includes("res.cloudinary.com")) {
        deleteByUrl(c.icon, "image").catch(()=>{});
      } else if (c.icon.startsWith("/uploads/img/")) {
        deleteImage(c.icon.split("/uploads/img/")[1]).catch(()=>{});
      }
    }

    res.json({ id:Number(r.id),name:r.name,icon:r.icon,iconType:r.icon_type,bannerColor:r.banner_color,enabled:r.enabled,custom:r.custom });
  } catch(err) {
    console.error("[categories/put]",err.message);
    res.status(500).json({ error:"Internal server error" });
  }
});

/* PATCH /api/categories/:id/toggle */
router.patch("/:id/toggle", requireRole("admin"), async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { rows } = await pool.query(
      "UPDATE categories SET enabled=NOT enabled WHERE id=$1 RETURNING *",[id]
    );
    if (!rows.length) return res.status(404).json({ error:"Category not found" });
    const c=rows[0];
    invalidateCategoriesCache();
    res.json({ id:Number(c.id),name:c.name,icon:c.icon,iconType:c.icon_type,bannerColor:c.banner_color,enabled:c.enabled,custom:c.custom });
  } catch(err) {
    res.status(500).json({ error:"Internal server error" });
  }
});

/* DELETE /api/categories/:id */
router.delete("/:id", requireRole("admin"), async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { rows:target } = await pool.query("SELECT * FROM categories WHERE id=$1",[id]);
    if (!target.length) return res.status(404).json({ error:"Category not found" });
    await pool.query("DELETE FROM categories WHERE id=$1",[id]);
    invalidateCategoriesCache();
    const t = target[0];
    if (t.icon_type==="image" && typeof t.icon==="string") {
      if (t.icon.includes("res.cloudinary.com")) {
        deleteByUrl(t.icon, "image").catch(()=>{});
      } else if (t.icon.startsWith("/uploads/img/")) {
        // Legacy icon uploaded before the Cloudinary migration — still
        // stored as a BYTEA row, clean it up the old way.
        const imgId = t.icon.split("/uploads/img/")[1];
        deleteImage(imgId).catch(()=>{});
      }
    }
    res.json({ message:"Deleted" });
  } catch(err) {
    res.status(500).json({ error:"Internal server error" });
  }
});

module.exports = router;
