/**
 * services/cloudinaryStore.js
 *
 * Permanent image/file storage backed by Cloudinary.
 *
 * Why: storing/reading large BYTEA blobs (icons, certificates, videos) keeps
 * the database busy and its size (Supabase plans include a fixed amount of
 * database storage) growing for no good reason.
 * Cloudinary is purpose-built for binary asset storage/CDN delivery, so we
 * upload every file there and store only the resulting secure URL (a small
 * TEXT value) in Postgres. Nothing binary ever touches the server disk or
 * the database.
 *
 * Flow: multer memoryStorage (buffer in RAM only, never disk) → Cloudinary
 * upload_stream → secure_url → caller stores that URL string in Postgres.
 *
 * Credentials come only from environment variables (CLOUDINARY_CLOUD_NAME,
 * CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET). Never hardcode secrets here.
 */
"use strict";

const cloudinary = require("cloudinary").v2;

let _configured = false;
function ensureConfigured() {
  if (_configured) return;
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    throw new Error(
      "Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and " +
      "CLOUDINARY_API_SECRET in backend/.env (see .env.example)."
    );
  }
  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key:    CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
    secure:     true,
  });
  _configured = true;
}

/** True once real Cloudinary credentials are present in the environment. */
function isConfigured() {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  return Boolean(CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET);
}

/**
 * Upload a buffer (already validated/size-limited by multer) to Cloudinary
 * and return its permanent secure URL + public_id.
 *
 * @param {Buffer} buffer          File bytes (from multer memoryStorage — never written to disk)
 * @param {Object} opts
 * @param {string} opts.folder     Cloudinary folder, e.g. "geoserve/category-icons"
 * @param {string} [opts.resourceType] "image" | "video" | "raw" | "auto" (default "auto")
 * @param {string} [opts.publicId] Optional explicit public_id (otherwise Cloudinary generates one)
 * @returns {Promise<{url: string, publicId: string, resourceType: string}>}
 */
function uploadBuffer(buffer, { folder, resourceType = "auto", publicId } = {}) {
  ensureConfigured();
  if (!buffer || !buffer.length) return Promise.reject(new Error("No file data to upload"));

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: resourceType,
        public_id: publicId,
        overwrite: false,
        // Images/videos are content-addressed by Cloudinary's own id scheme
        // here, so every upload is immutable — safe to cache forever on the
        // client/CDN side (see routes that hand these URLs to the frontend).
      },
      (err, result) => {
        if (err) return reject(err);
        resolve({ url: result.secure_url, publicId: result.public_id, resourceType: result.resource_type });
      }
    );
    stream.end(buffer);
  });
}

/** Extract a Cloudinary public_id from one of our secure URLs, best-effort. */
function publicIdFromUrl(url) {
  if (typeof url !== "string" || !url.includes("res.cloudinary.com")) return null;
  // .../upload/v168.../geoserve/category-icons/abc123.png -> geoserve/category-icons/abc123
  const m = url.match(/\/upload\/(?:v\d+\/)?(.+?)(?:\.[a-zA-Z0-9]+)?$/);
  return m ? m[1] : null;
}

/** Delete a previously-uploaded asset by its secure URL. Safe to call on non-Cloudinary values. */
async function deleteByUrl(url, resourceType = "image") {
  const publicId = publicIdFromUrl(url);
  if (!publicId) return false;
  ensureConfigured();
  try {
    await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
    return true;
  } catch (e) {
    console.error("[cloudinaryStore] delete failed:", e.message);
    return false;
  }
}

module.exports = { uploadBuffer, deleteByUrl, publicIdFromUrl, isConfigured };
