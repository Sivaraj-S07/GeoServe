"use strict";

const fs = require("fs");
const { Pool } = require("pg");

// ── Connection / SSL configuration (Supabase PostgreSQL) ─────────────────────
//
// DATABASE_URL should be a Supabase connection string (Dashboard → Connect):
//
//   Session pooler (recommended for Render / any IPv4-only host, port 5432):
//     postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres
//   Transaction pooler (serverless / very high connection counts, port 6543):
//     postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres
//   Direct connection (IPv6 only unless you buy the IPv4 add-on):
//     postgresql://postgres:<password>@db.<project-ref>.supabase.co:5432/postgres
//
// Any Neon / local / other Postgres URL keeps working too.
//
// WHY the SSL query parameters are stripped from the URL:
//   node-postgres lets values parsed from the connection string OVERRIDE the
//   `ssl` option passed to `new Pool()`. A `?sslmode=...` in the URL would
//   therefore silently win over everything below (and newer pg versions print
//   a deprecation warning for sslmode=require/prefer). We remove sslmode /
//   channel_binding / pgbouncer / uselibpqcompat from the URL, remember the
//   requested sslmode, and build ONE explicit `ssl` object ourselves.
//
// WHY Supabase needs special handling:
//   Supabase serves its TLS certificate from its own certificate authority
//   ("Supabase Root 2021 CA"), which is NOT in Node's default trust store.
//   Full verification against system CAs fails with
//   SELF_SIGNED_CERT_IN_CHAIN. So for Supabase hosts:
//     • if you provide the CA  (DB_SSL_CA or DB_SSL_CA_FILE) → full verification
//     • otherwise                                             → encrypted, but
//       the certificate chain is not verified (same as libpq sslmode=require)
//   Download the CA from Supabase Dashboard → Database → Settings →
//   SSL Configuration → "Download certificate", then set DB_SSL_CA_FILE.
//
//   Override at any time with DB_SSL_REJECT_UNAUTHORIZED=true|false.

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

function fail(message) {
  console.error(message);
  process.exit(1);
}

function loadCa() {
  if (process.env.DB_SSL_CA_FILE) {
    try {
      return fs.readFileSync(process.env.DB_SSL_CA_FILE, "utf-8");
    } catch (e) {
      fail(`\n[DB Pool] ✗ Cannot read DB_SSL_CA_FILE (${process.env.DB_SSL_CA_FILE}): ${e.message}\n`);
    }
  }
  if (process.env.DB_SSL_CA) {
    // Allow the PEM to be stored on one line with literal "\n" (handy on Render).
    return process.env.DB_SSL_CA.replace(/\\n/g, "\n");
  }
  return undefined;
}

function buildConfig() {
  const raw = (process.env.DATABASE_URL || "").trim();

  if (!raw) {
    fail(
      "\n[DB Pool] ✗ DATABASE_URL is not set (or is empty).\n" +
      "  Without it, the 'pg' driver silently falls back to localhost:5432,\n" +
      "  which produces a confusing ECONNREFUSED error instead of this message.\n\n" +
      "  Fix: in backend/.env, set your Supabase connection string:\n" +
      "    DATABASE_URL=postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres\n" +
      "  (Supabase Dashboard → Connect → Session pooler)\n\n" +
      "  Common causes of an empty value even when the line looks correct:\n" +
      "    • the .env file doesn't exist yet (copy .env.example to .env)\n" +
      "    • a '#' character anywhere in the value — dotenv treats it as the\n" +
      "      start of a comment and truncates everything after it. If your\n" +
      "      password contains '#', URL-encode it as %23 (and '@' as %40,\n" +
      "      '/' as %2F, ':' as %3A) or wrap the whole value in double quotes.\n" +
      "    • the file was saved as .env.txt instead of .env (enable 'show\n" +
      "      file extensions' in Windows Explorer to check)\n" +
      "    • Supabase's '[YOUR-PASSWORD]' placeholder was left in the URL\n"
    );
  }

  if (/\[YOUR-PASSWORD\]/i.test(raw)) {
    fail("\n[DB Pool] ✗ DATABASE_URL still contains the '[YOUR-PASSWORD]' placeholder — replace it with your Supabase database password (without the square brackets).\n");
  }

  let parsed;
  try {
    parsed = new URL(raw);
  } catch (e) {
    // Do not echo the URL back: it contains the database password.
    fail(`\n[DB Pool] ✗ DATABASE_URL could not be parsed as a URL: ${e.message}\n  If your password contains special characters (@ : / # ? %), URL-encode them (%40 %3A %2F %23 %3F %25).\n`);
  }
  if (!parsed.hostname) fail("\n[DB Pool] ✗ DATABASE_URL has no host.\n");

  const host = parsed.hostname.toLowerCase();
  const isSupabase = /\.supabase\.(co|com)$/.test(host);
  const isLocal = LOCAL_HOSTS.has(host);
  const isTransactionPooler = isSupabase && parsed.port === "6543";

  // Remember what the URL asked for, then remove every TLS-related parameter so
  // that node-postgres cannot override the explicit `ssl` option below.
  const requestedMode = (parsed.searchParams.get("sslmode") || "").toLowerCase();
  for (const p of ["sslmode", "sslcert", "sslkey", "sslrootcert", "channel_binding", "pgbouncer", "uselibpqcompat", "supa"]) {
    parsed.searchParams.delete(p);
  }
  const connectionString = parsed.toString().replace(/\?$/, "");

  // ── Decide the SSL settings ────────────────────────────────────────────────
  const ca = loadCa();
  let ssl;
  let sslLabel;

  if (requestedMode === "disable" || (isLocal && !requestedMode)) {
    ssl = false;
    sslLabel = "disabled";
  } else {
    const strict = requestedMode === "verify-full" || requestedMode === "verify-ca";
    const envOverride = process.env.DB_SSL_REJECT_UNAUTHORIZED; // "true" | "false" | undefined

    let reject;
    if (envOverride === "true") reject = true;
    else if (envOverride === "false") reject = false;
    else if (ca) reject = true;                 // CA supplied → verify against it
    else if (strict) reject = true;             // URL explicitly asked for verification
    else if (isSupabase) reject = false;        // Supabase CA isn't in Node's trust store
    else reject = true;                         // other managed providers (public CA) → verify

    ssl = { rejectUnauthorized: reject };
    if (ca) ssl.ca = ca;
    sslLabel = reject ? (ca ? "verified with provided CA" : "verified (system CAs)") : "encrypted, certificate not verified";

    if (isSupabase && !reject) {
      console.warn(
        "[DB Pool] ⚠ Supabase TLS certificate chain is NOT being verified (connection is still encrypted).\n" +
        "          For full verification download the CA from Supabase Dashboard → Database → Settings →\n" +
        "          SSL Configuration and set DB_SSL_CA_FILE=/path/to/prod-ca-2021.crt (or DB_SSL_CA)."
      );
    }
  }

  return { connectionString, ssl, sslLabel, isSupabase, isTransactionPooler, host };
}

const cfg = buildConfig();

const pool = new Pool({
  connectionString: cfg.connectionString,
  ssl: cfg.ssl,
  max:                     parseInt(process.env.DB_POOL_MAX)     || 10,
  idleTimeoutMillis:       parseInt(process.env.DB_IDLE_TIMEOUT) || 30000,
  connectionTimeoutMillis: parseInt(process.env.DB_CONN_TIMEOUT) || 10000,
  // Keep TCP connections to the Supabase pooler alive so idle sockets are not
  // silently dropped by the network between Render and Supabase.
  keepAlive: true,
});

pool.on("error", (err) => {
  console.error("[DB Pool] Unexpected client error:", err.message);
});

// Verify connectivity on startup and log clearly
pool.connect()
  .then((client) => {
    client.release();
    const target = cfg.isSupabase
      ? (cfg.isTransactionPooler ? "Supabase (transaction pooler)" : "Supabase")
      : "PostgreSQL";
    console.log(`[DB Pool] ✓ ${target} connection established (SSL: ${cfg.sslLabel})`);
  })
  .catch((err) => {
    console.error("[DB Pool] ✗ Failed to connect to PostgreSQL:", err.message);
    if (/ENETUNREACH|EAI_AGAIN|ENOTFOUND/.test(err.code || err.message) && /^db\..+\.supabase\.co$/.test(cfg.host)) {
      console.error(
        "[DB Pool]   Supabase's direct host (db.<ref>.supabase.co) is IPv6-only. Hosts without IPv6 (e.g. Render)\n" +
        "[DB Pool]   must use the Session pooler URL (…pooler.supabase.com:5432) from Dashboard → Connect."
      );
    }
    if (/self[- ]signed certificate|SELF_SIGNED_CERT/i.test(err.message)) {
      console.error(
        "[DB Pool]   The server's certificate chain could not be verified. For Supabase either provide its CA\n" +
        "[DB Pool]   (DB_SSL_CA_FILE / DB_SSL_CA) or remove sslmode=verify-full from DATABASE_URL."
      );
    }
    if (/Tenant or user not found/i.test(err.message)) {
      console.error(
        "[DB Pool]   'Tenant or user not found': the pooler username must be postgres.<project-ref>\n" +
        "[DB Pool]   (not just 'postgres') and the region host must match your project."
      );
    }
    // Don't crash process — pool will retry on next query
  });

module.exports = pool;
