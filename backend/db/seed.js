#!/usr/bin/env node
/**
 * db/seed.js — applies db/seed.sql (categories, Admin Portal login, dummy
 * users & workers). Idempotent: safe to run any number of times.
 *
 * Usage:  npm run seed      (run `npm run migrate` first on a brand-new database)
 */
require("dotenv").config({ path: require("path").join(__dirname, "../.env") });

const fs   = require("fs");
const path = require("path");
const pool = require("./pool");

async function run() {
  console.log("\n▶  GeoServe → seeding demo data\n");
  const sql = fs.readFileSync(path.join(__dirname, "seed.sql"), "utf-8");
  const client = await pool.connect();
  try {
    await client.query(sql);
    const { rows: [c] } = await client.query(
      `SELECT (SELECT COUNT(*) FROM users WHERE role='admin')  AS admins,
              (SELECT COUNT(*) FROM users WHERE role='user')   AS users,
              (SELECT COUNT(*) FROM users WHERE role='worker') AS workers,
              (SELECT COUNT(*) FROM workers)                   AS worker_profiles,
              (SELECT COUNT(*) FROM categories)                AS categories`
    );
    console.log("   ✓ Seed applied");
    console.log(`     admins=${c.admins} users=${c.users} workers=${c.workers} worker_profiles=${c.worker_profiles} categories=${c.categories}`);
    console.log("\n   Admin Portal : geoserve@gmail.com / Geoserve@2026");
    console.log("   Users        : <email> / User@123");
    console.log("   Workers      : <email> / Worker@123\n");
  } catch (e) {
    console.error("\n   ✗ Seed failed:", e.message, "\n");
    try { await client.query("ROLLBACK"); } catch {}
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}
run();
