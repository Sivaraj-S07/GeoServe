#!/usr/bin/env node
/**
 * scripts/copy-neon-to-supabase.js
 *
 * One-time, re-runnable copy of ALL existing data from your old Neon (or any
 * PostgreSQL) database into your new Supabase database — no pg_dump / psql
 * install required, works the same on Windows, macOS and Linux.
 *
 *   SOURCE_DATABASE_URL = the OLD database (Neon)      ← read-only, never modified
 *   DATABASE_URL        = the NEW database (Supabase)  ← written to
 *
 * Usage (from backend/):
 *   SOURCE_DATABASE_URL="postgresql://…neon.tech/…" npm run copy:neon-to-supabase
 *   npm run copy:neon-to-supabase -- --dry-run     # only compare/print row counts
 *
 * PowerShell:
 *   $env:SOURCE_DATABASE_URL="postgresql://…"; npm run copy:neon-to-supabase
 *
 * What it does
 *   1. Applies db/schema.sql to Supabase (idempotent) so every table exists.
 *   2. Copies each table in foreign-key order, using server-side JSON so every
 *      type (BIGINT, TIMESTAMPTZ incl. microseconds, JSONB, BYTEA, Tamil/Unicode
 *      text) round-trips exactly. Only columns present in BOTH databases are
 *      copied, so an older Neon schema (missing newer columns) still works —
 *      Supabase's column defaults fill the gaps.
 *   3. Inserts with ON CONFLICT DO NOTHING, so re-running never duplicates rows
 *      (admin_wallet's single row is overwritten with the Neon values).
 *   4. Resets the app_images sequence so new uploads don't collide with copied ids.
 *   5. Prints a source-vs-destination row-count table and exits non-zero on a
 *      mismatch. The whole copy is ONE transaction: it fully applies or not at all.
 *
 * Skipped on purpose: `idempotency` (short-lived payment locks — meaningless to copy).
 */
"use strict";

require("dotenv").config({ path: require("path").join(__dirname, "../.env") });

const fs   = require("fs");
const path = require("path");
const { Pool } = require("pg");

const DRY_RUN = process.argv.includes("--dry-run");

// Parents before children. (Only some relationships are real FOREIGN KEYs, but
// this order is also the logical one.)
const TABLES = [
  "users", "categories", "workers", "bookings", "messages", "verifications",
  "support_messages", "admin_notifications", "admin_wallet", "wallet_transactions",
  "history", "app_images", "ratings", "cancellation_requests", "payments",
];
const OVERWRITE = { admin_wallet: "id" };   // singleton row: take the Neon values
const BATCH     = { app_images: 10 };       // BYTEA rows can be large
const DEFAULT_BATCH = 500;

function die(msg) { console.error("\n❌ " + msg + "\n"); process.exit(1); }

const sourceUrl = (process.env.SOURCE_DATABASE_URL || "").trim();
if (!sourceUrl) die("SOURCE_DATABASE_URL is not set. Put your OLD Neon connection string in it (see .env.example).");
if (!(process.env.DATABASE_URL || "").trim()) die("DATABASE_URL (your NEW Supabase connection string) is not set.");

function hostOf(u) { try { return new URL(u).host.toLowerCase(); } catch { return ""; } }
if (hostOf(sourceUrl) === hostOf(process.env.DATABASE_URL)) {
  die("SOURCE_DATABASE_URL and DATABASE_URL point at the same host — refusing to copy a database onto itself.");
}

// Source pool: same idea as db/pool.js — strip TLS params from the URL so they
// can't override the explicit ssl option; verify certificates (Neon uses a public CA).
function sourcePool() {
  let u;
  try { u = new URL(sourceUrl); } catch (e) { die("SOURCE_DATABASE_URL could not be parsed: " + e.message); }
  const mode = (u.searchParams.get("sslmode") || "").toLowerCase();
  for (const p of ["sslmode", "channel_binding", "uselibpqcompat"]) u.searchParams.delete(p);
  const local = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(u.hostname);
  const ssl = (mode === "disable" || (local && !mode)) ? false
            : { rejectUnauthorized: process.env.SOURCE_SSL_REJECT_UNAUTHORIZED !== "false" };
  return new Pool({ connectionString: u.toString().replace(/\?$/, ""), ssl, max: 2, connectionTimeoutMillis: 20000 });
}

const qi = (id) => '"' + String(id).replace(/"/g, '""') + '"';

async function columnsOf(client, table) {
  const { rows } = await client.query(
    `SELECT column_name FROM information_schema.columns
      WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position`, [table]);
  return rows.map((r) => r.column_name);
}

async function pkOf(client, table) {
  const { rows } = await client.query(
    `SELECT a.attname
       FROM pg_index i
       JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
      WHERE i.indrelid = ('public.' || quote_ident($1))::regclass AND i.indisprimary
      ORDER BY array_position(i.indkey::int[], a.attnum::int)`, [table]);
  return rows.map((r) => r.attname);
}

async function count(client, table) {
  const { rows } = await client.query(`SELECT COUNT(*)::bigint AS n FROM public.${qi(table)}`);
  return Number(rows[0].n);
}

async function run() {
  console.log(`\n▶  Neon → Supabase data copy${DRY_RUN ? "  (DRY RUN — nothing will be written)" : ""}\n`);

  const src = sourcePool();
  const dst = require("../db/pool");           // Supabase (DATABASE_URL)

  const s = await src.connect().catch((e) => die("Cannot connect to SOURCE_DATABASE_URL: " + e.message));
  const d = await dst.connect().catch((e) => die("Cannot connect to DATABASE_URL (Supabase): " + e.message));
  const report = [];

  try {
    // 1. Ensure the schema exists on Supabase (idempotent).
    if (!DRY_RUN) {
      console.log("1. Applying db/schema.sql to Supabase …");
      await d.query(fs.readFileSync(path.join(__dirname, "../db/schema.sql"), "utf-8"));
      console.log("   ✓ schema ready\n");
    }

    if (!DRY_RUN) await d.query("BEGIN");

    // 2. Copy tables
    console.log("2. Copying tables …");
    for (const t of TABLES) {
      const exists = (await s.query("SELECT to_regclass($1) AS r", [`public.${qi(t)}`])).rows[0].r;
      if (!exists) { console.log(`   • ${t.padEnd(24)} not in source — skipped`); report.push({ t, src: "—", dst: "—", ok: true }); continue; }

      const srcCols = await columnsOf(s, t);
      const dstCols = await columnsOf(d, t);
      const cols    = srcCols.filter((c) => dstCols.includes(c));
      const dropped = srcCols.filter((c) => !dstCols.includes(c));
      const srcCount = await count(s, t);

      if (DRY_RUN) {
        const dn = dstCols.length ? await count(d, t).catch(() => null) : null;
        console.log(`   • ${t.padEnd(24)} source rows: ${String(srcCount).padStart(6)}   supabase rows: ${dn === null ? "(table missing)" : dn}`);
        continue;
      }

      const pk = await pkOf(s, t);
      const orderBy = pk.length ? pk.map(qi).join(", ") : "1";
      const colList = cols.map(qi).join(", ");
      const size    = BATCH[t] || DEFAULT_BATCH;
      const conflict = OVERWRITE[t]
        ? `ON CONFLICT (${qi(OVERWRITE[t])}) DO UPDATE SET ${cols.filter((c) => c !== OVERWRITE[t]).map((c) => `${qi(c)}=EXCLUDED.${qi(c)}`).join(", ")}`
        : "ON CONFLICT DO NOTHING";

      let inserted = 0;
      for (let off = 0; off < srcCount; off += size) {
        const { rows } = await s.query(
          `SELECT COALESCE(json_agg(row_to_json(x)), '[]'::json)::text AS j
             FROM (SELECT ${colList} FROM public.${qi(t)} ORDER BY ${orderBy} LIMIT $1 OFFSET $2) x`,
          [size, off]);
        const r = await d.query(
          `INSERT INTO public.${qi(t)} (${colList})
             SELECT ${colList} FROM json_populate_recordset(NULL::public.${qi(t)}, $1::json)
           ${conflict}`,
          [rows[0].j]);
        inserted += r.rowCount;
      }
      console.log(`   ✓ ${t.padEnd(24)} ${String(srcCount).padStart(6)} rows read, ${String(inserted).padStart(6)} written` +
                  (dropped.length ? `   (ignored source-only columns: ${dropped.join(", ")})` : ""));
    }

    if (DRY_RUN) { console.log("\nDry run complete — no changes made.\n"); return; }

    // 3. Sequences
    console.log("\n3. Resetting sequences …");
    const { rows: seqs } = await d.query(
      `SELECT c.relname AS tbl, a.attname AS col, pg_get_serial_sequence('public.' || quote_ident(c.relname), a.attname) AS seq
         FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
         JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped
        WHERE n.nspname='public' AND c.relkind='r'`);
    for (const q of seqs.filter((x) => x.seq)) {
      await d.query(
        `SELECT setval($1, COALESCE((SELECT MAX(${qi(q.col)}) FROM public.${qi(q.tbl)}), 1),
                          (SELECT MAX(${qi(q.col)}) IS NOT NULL FROM public.${qi(q.tbl)}))`, [q.seq]);
      console.log(`   ✓ ${q.tbl}.${q.col}`);
    }

    await d.query("COMMIT");

    // 4. Verify
    console.log("\n4. Verifying row counts …\n");
    console.log("   table                     neon   supabase");
    let bad = 0;
    for (const t of TABLES) {
      const exists = (await s.query("SELECT to_regclass($1) AS r", [`public.${qi(t)}`])).rows[0].r;
      if (!exists) continue;
      const a = await count(s, t), b = await count(d, t);
      const ok = b >= a;                       // >= : Supabase may already hold newer rows
      if (!ok) bad++;
      console.log(`   ${t.padEnd(24)} ${String(a).padStart(6)}   ${String(b).padStart(8)}   ${ok ? "✓" : "✗ MISSING ROWS"}`);
    }
    if (bad) die(`${bad} table(s) have fewer rows in Supabase than in the source. Nothing was lost in the source; re-run the script and check the errors above.`);
    console.log("\n✅  Copy complete. The source database was only read, never modified.\n");
  } catch (err) {
    if (!DRY_RUN) await d.query("ROLLBACK").catch(() => {});
    console.error("\n❌  Copy FAILED (rolled back, Supabase left unchanged by this run):", err.message);
    process.exitCode = 1;
  } finally {
    s.release(); d.release();
    await src.end().catch(() => {}); await dst.end().catch(() => {});
  }
}

run();
