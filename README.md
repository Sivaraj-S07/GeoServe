# GeoServe

GeoServe is a geo-based local services marketplace that connects customers with
verified local workers (plumbers, electricians, cleaners, and more). It has three
experiences in one app:

- **Customer site** — search, book, chat with, and rate local workers
- **Worker portal** — manage bookings, availability, verification, and payouts
- **Admin Portal** — user/worker management, bookings, categories, analytics,
  payments, and support, available at **`/admin`**

## Project Structure

```
GeoServe/
├── frontend/            React + Vite app — customer/worker site AND the
│                        Admin Portal (mounted at /admin via React Router)
│   └── src/
│       ├── admin/       Admin Portal — pages, components, its own auth
│       ├── pages/       Customer/worker pages
│       ├── components/  Shared UI components
│       ├── context/     Auth + Theme context (Theme is shared with /admin)
│       └── i18n/        English + Tamil translations (shared, covers /admin too)
├── backend/              Node.js + Express API (PostgreSQL via `pg`)
│   ├── routes/           REST endpoints
│   ├── services/         Business logic (commission, payments, history…)
│   ├── db/                pool.js (Supabase-aware connection), schema.sql, migrate.js
│   ├── scripts/           copy-neon-to-supabase.js (one-time data copy)
│   └── server.js
├── supabase/migrations/  Complete Supabase schema as one SQL file (optional)
├── supabase/seed.sql     Demo data: admin login, 10 users, 12 workers, 8 categories
├── render.yaml           Backend deploy config (Render)
└── README.md
```

The Admin Portal used to be a separate Vite project running on its own port.
It has been merged into `frontend/` and is now served from the same app at
`/admin/*` (e.g. `/admin/login`, `/admin/users`, `/admin/bookings`), so there is
only one frontend to install, run, and deploy.

## Tech Stack

| Layer     | Technology |
|-----------|------------|
| Frontend  | React 18, Vite 5, React Router 6, i18next (English/Tamil), Axios, Google Maps JavaScript API |
| Backend   | Node.js, Express 4, JWT auth, bcrypt, Helmet, rate limiting |
| Database  | PostgreSQL on [Supabase](https://supabase.com), raw `pg` driver + hand-written schema/migrations |
| Realtime  | Server-Sent Events (SSE) for live notifications |

> **Note on the database layer:** this codebase uses the native `pg` driver with
> a SQL schema (`backend/db/schema.sql`) and an auto-migration runner
> (`backend/db/migrate.js`) — not Prisma. Introducing Prisma would mean
> rewriting every route and service's data-access code, which is a much larger,
> separate undertaking with real risk of introducing regressions that can't be
> verified without a live database connection. The existing `pg`-based setup
> was fully preserved, cleaned up, and verified working here instead.

## Prerequisites

- Node.js ≥ 18
- A PostgreSQL database — a [Supabase](https://supabase.com) project (any Postgres works locally)

## Installation & Setup

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env
# Edit .env and set DATABASE_URL, JWT_SECRET (and optionally COOKIE_SECRET, RAZORPAY_*)
npm start
```

`npm start` runs `db/migrate.js` (creates/updates all tables) and then starts
the server. The API listens on `http://localhost:5000` by default.

For local development with auto-restart on file changes:

```bash
npm run dev
```

### 2. Frontend (customer site + Admin Portal)

```bash
cd frontend
npm install
cp .env.example .env   # optional for local dev — Vite already proxies /api to :5000
npm run dev
```

The app runs on `http://localhost:5173`:

- `http://localhost:5173/` → customer/worker site
- `http://localhost:5173/admin` → Admin Portal

## Environment Variables

### `backend/.env`

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | ✅ | Supabase connection string — Dashboard → **Connect** → **Session pooler** (`postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres`) |
| `DB_SSL_CA_FILE` / `DB_SSL_CA` | | Supabase CA certificate (file path / PEM text) to fully verify the TLS connection. Optional — without it the connection is encrypted but the chain isn't verified. |
| `DB_SSL_REJECT_UNAUTHORIZED` | | `true`/`false` to force certificate verification on/off |
| `DB_POOL_MAX` / `DB_IDLE_TIMEOUT` / `DB_CONN_TIMEOUT` | | Pool tuning (defaults `10` / `30000` ms / `10000` ms) |
| `JWT_SECRET` | ✅ | Random 32+ character secret — server refuses to start without it in production |
| `PORT` | | API port (default `5000`) |
| `CORS_ORIGIN` | | Comma-separated allowed frontend origin(s) |
| `COOKIE_SECRET` | | Defaults to `JWT_SECRET` if unset |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_ACCOUNT_NUMBER` | | Leave blank to run worker payouts in simulation mode. Required (not simulated) for real customer UPI payment collection — see below. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | | Admin Portal login. Created/synced (bcrypt) on every `npm start` / `npm run migrate`. Defaults in `.env.example`: `geoserve@gmail.com` / `Geoserve@2026`. |
| `RAZORPAY_WEBHOOK_SECRET` | | From Razorpay Dashboard → Settings → Webhooks. Required for `POST /api/payments/webhook` to verify events. |

### `frontend/.env`

| Variable | Required | Description |
|---|---|---|
| `VITE_API_URL` | | Leave blank for local dev (Vite proxies `/api` → `localhost:5000`). Set to your deployed backend URL + `/api` in production. |
| `VITE_GOOGLE_MAPS_API_KEY` | ✅ for Google Maps | Browser API key — see **Google Maps Setup** below. If blank/invalid the app falls back to the built-in OpenStreetMap map. |
| `VITE_GOOGLE_MAPS_MAP_ID` | | Optional Cloud Map ID (default `DEMO_MAP_ID`, fine for development). |

> Never commit a populated `.env` file. Only `.env.example` files (with
> placeholder values) are checked into this repository.

## Database Setup

The schema and all migrations live in `backend/db/schema.sql` and
`backend/db/migrate.js`. Running `npm start` or `npm run migrate` from
`backend/` applies them automatically — no manual SQL is required. Migrations
are idempotent (`CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`), so
they're safe to re-run.

```bash
cd backend
npm run migrate     # apply schema/migrations only, without starting the server
```

## Running the Project

Open two terminals:

```bash
# Terminal 1
cd backend && npm start

# Terminal 2
cd frontend && npm run dev
```

Then visit `http://localhost:5173`.

## Build Commands

```bash
cd frontend
npm run build      # outputs static build to frontend/dist
npm run preview    # preview the production build locally
```

The backend doesn't require a build step — `npm start` runs it directly with Node.

## Deployment

- **Backend** — `render.yaml` is included for one-click deploy to
  [Render](https://render.com). Set `DATABASE_URL` (the Supabase **Session pooler** string — Render has no
  IPv6, so the direct `db.<ref>.supabase.co` host will not work) and the other
  secrets in the Render dashboard (`JWT_SECRET` is auto-generated by `render.yaml`).
- **Frontend** — `frontend/vercel.json` is included for deploy to
  [Vercel](https://vercel.com). It rewrites all non-`/api` paths to
  `index.html` so client-side routes like `/admin/users` work on page refresh.
  Set `VITE_API_URL` to your deployed backend's `/api` URL in the Vercel
  project's environment variables.

## Google Maps Setup

The worker map (customer dashboard, worker profile page) uses the **Google Maps
JavaScript API**; the worker's "Navigate to customer" dialog uses the **Maps Embed
API**. Both need one browser API key:

1. Open <https://console.cloud.google.com/google/maps-apis/credentials> → create/select a project and **enable billing** (Google provides a monthly free credit).
2. **Library** → enable **Maps JavaScript API** and **Maps Embed API**.
3. **Credentials → Create credentials → API key**, then restrict it:
   - *Application restrictions* → **Websites (HTTP referrers)** → add `http://localhost:5173/*` and your production URL, e.g. `https://your-app.vercel.app/*`
   - *API restrictions* → Maps JavaScript API + Maps Embed API
4. Put the key in `frontend/.env`:
   ```
   VITE_GOOGLE_MAPS_API_KEY=AIza...your-key...
   ```
   Restart `npm run dev` (Vite only reads `.env` at startup). On Vercel add the same
   variable under *Settings → Environment Variables* and redeploy.

If the key is missing, wrong, unbilled or referrer-blocked, `MapView` automatically
falls back to the previous keyless OpenStreetMap/Leaflet map, so the page never
shows a broken grey map. A browser-console warning explains what to fix.

## Demo / Seed Accounts

Seed data lives in `backend/db/seed.sql` (also copied to `supabase/seed.sql`). It is
idempotent — safe to run repeatedly — and creates the Admin Portal login, 8 service
categories, 10 customer accounts and 12 verified worker accounts (all bcrypt-hashed).

```bash
cd backend
npm run migrate      # creates the tables (also done by `npm start`)
npm run seed         # inserts the demo data
# or:  npm run setup   (migrate + seed in one go)
```

…or paste `supabase/seed.sql` into the **Supabase SQL Editor** after the schema exists.

| Role | Email | Password |
|---|---|---|
| **Admin Portal** (`/admin/login`) | geoserve@gmail.com | Geoserve@2026 |
| User | alice@gmail.com | User@123 |
| Worker | rajesh@gmail.com | Worker@123 |

<details><summary>All demo accounts</summary>

**Users** (password `User@123`): alice@gmail.com · arun.kumar@gmail.com · priya.lakshmi@gmail.com ·
karthik.raja@gmail.com · divya.bharathi@gmail.com · suresh.babu@gmail.com · meena.kumari@gmail.com ·
vignesh.ram@gmail.com · anitha.selvam@gmail.com · harish.narayanan@gmail.com

**Workers** (password `Worker@123`): rajesh@gmail.com (Plumber) · senthil.kumar@gmail.com (Electrician) ·
murugan.s@gmail.com (Carpenter) · ganesh.p@gmail.com (Painter) · lakshmi.devi@gmail.com (Cleaner) ·
bala.subramani@gmail.com (AC Technician) · ravi.chandran@gmail.com (Mechanic, currently unavailable) ·
selvi.muthu@gmail.com (Gardener) · manoj.kumar@gmail.com (Plumber) · dinesh.raj@gmail.com (Electrician) ·
kavitha.rani@gmail.com (Cleaner) · prakash.v@gmail.com (Carpenter)
</details>

Admin logs in at `/admin`; users and workers log in at `/` and select their role.
**These are demo credentials — change or remove them before going to production.**

## Features

- Location-based worker search and interactive map
- In-app chat, bookings, and star ratings
- Worker identity verification workflow
- Commission wallet and simulated/real (Razorpay) payouts
- Razorpay Payment Gateway for customer bookings — Orders + UPI QR Code API,
  webhook-verified, real-time Socket.IO status updates (see below)
- Mutual booking-cancellation workflow (request → approve/reject) with
  automatic extra-time billing
- Real-time notifications via Server-Sent Events + Socket.IO
- Bilingual UI (English / Tamil)
- Admin Portal: users, workers, bookings, categories, analytics, payments, support

## Razorpay Payment Gateway Setup

Customer-side booking payments use two real Razorpay APIs — Orders and the
UPI QR Code API — instead of any mock/simulated flow. This is separate from
the worker-payout simulation mode described above: **payment collection
always requires real Razorpay credentials.**

1. Get your Key ID/Secret from https://dashboard.razorpay.com/app/keys and
   set `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` in `backend/.env`.
2. In the Razorpay Dashboard, go to **Settings → Webhooks** and add:
   - URL: `https://<your-backend-domain>/api/payments/webhook`
   - Secret: any value you choose — set the same value as
     `RAZORPAY_WEBHOOK_SECRET` in `backend/.env`
   - Events: `qr_code.credited`, `payment.captured`, `payment.failed`
3. Restart the backend. Booking payments will now create a real Razorpay
   order + scannable UPI QR, and the booking is only marked `confirmed`/paid
   once Razorpay's webhook verifies the payment server-side.

Without `RAZORPAY_WEBHOOK_SECRET`/keys configured, `POST /api/payments`
returns a clear "not configured" error rather than a fake QR code — there is
no mock mode for this part of the system.

## Troubleshooting

**`ECONNREFUSED ::1:5432` / `127.0.0.1:5432` when running `npm start`**
This means `DATABASE_URL` is empty or wasn't parsed, so `pg` silently fell back
to a default local connection. As of this build, `backend/db/pool.js` now
fails fast with a specific diagnostic instead of this confusing error — run
`npm start` again and read the new message. The most common causes:
- `backend/.env` doesn't exist yet — copy it: `cp .env.example .env` (or on
  Windows PowerShell: `Copy-Item .env.example .env`), then fill in the real
  values.
- A `#` character anywhere in `DATABASE_URL` (e.g. inside the password) —
  `dotenv` treats `#` as a comment marker and truncates everything after it.
  Wrap the whole value in double quotes if this applies:
  `DATABASE_URL="postgresql://...#..."`.
- The file was saved as `.env.txt` instead of `.env` — enable "show file
  extensions" in Windows Explorer to check.
- Free-tier Supabase projects are **paused after a week of inactivity** — restore
  the project in the dashboard, then restart the backend.
- `ENETUNREACH` / `ENOTFOUND` on a `db.<ref>.supabase.co` host: that host is
  IPv6-only. Use the **Session pooler** URL (`…pooler.supabase.com:5432`).
- `Tenant or user not found`: the pooler username must be `postgres.<project-ref>`
  (with the dot) and the pooler region host must match your project.
- `password authentication failed`: reset the database password in Supabase →
  Database → Settings, and URL-encode special characters in it (`@`→`%40`, `#`→`%23`).
- `self-signed certificate in certificate chain`: only appears if you set
  `sslmode=verify-full` without the Supabase CA — provide `DB_SSL_CA_FILE`, or
  drop `sslmode` from the URL.

## Verification Notes

The following was verified while producing this build — including a full
end-to-end run against a real PostgreSQL database (not just a syntax check):

- ✅ `frontend`: clean `npm install` and `npm run build` complete with zero errors
- ✅ `backend`: clean `npm install` succeeds; every route/service file passes a
  Node.js syntax check
- ✅ `cd backend && npm install && npm start` was run against a real local
  PostgreSQL 16 database: `db/migrate.js` created the full schema and seeded
  all demo data (categories, users, workers, bookings, etc.) with **zero
  errors**, and the server started and stayed up
- ✅ Live API requests were tested against that real database: `/api/categories`,
  and `/api/auth/login` for the seeded admin, user, and worker accounts all
  returned correct JWTs and user data
- ⚠️ What wasn't verified: your specific Supabase project (network/latency, the
  pooler, Supabase's certificate authority) and a full browser click-through of
  every page. `pool.js` handles Supabase, other managed Postgres (`sslmode=require`)
  and local Postgres (`sslmode=disable`); see the migration section below for
  what was and wasn't tested.

---

## 2026 Update — Cloudinary Image Storage, Premium Login UI, Low Database Usage

This update touched three areas without changing any existing authentication
logic, API contracts, routes, or PostgreSQL data.

### 1. Cloudinary permanent image storage

Previously, uploaded images (category icons, worker verification
certificates/videos) were stored as `BYTEA` rows directly in Postgres via
`backend/services/imageStore.js`. That works, but every upload/read grows
the database and burns compute moving binary data through the
Postgres connection.

**New flow:** `multer.memoryStorage()` (buffer in RAM only) → Cloudinary
(`backend/services/cloudinaryStore.js`) → the resulting `secure_url` is
stored as plain `TEXT` in Postgres (`categories.icon`,
`verifications.certificate_file`, `verifications.work_video`) — no schema
migration needed, those columns were already `TEXT`.

- Configure via env vars only: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`,
  `CLOUDINARY_API_SECRET` (see `backend/.env.example`). Nothing is
  hardcoded.
- **Backward compatible:** any image/document uploaded *before* this update
  is still a numeric `app_images.id` in the database and is still served
  correctly through the legacy `imageStore.js` / `/uploads/img/:id` and
  `/api/verification/file/:id` routes. Nothing old breaks or needs
  re-uploading.
- Deletes (`DELETE /api/categories/:id`, `DELETE /api/verification/:workerId`)
  now clean up the Cloudinary asset for new records and fall back to the
  legacy Postgres delete for old ones.

### 2. Premium Login UI

Both `frontend/src/pages/LoginPage.jsx` (User/Worker) and
`frontend/src/admin/pages/LoginPage.jsx` (Admin) got a visual-only
enhancement pass — **all existing state, handlers, validation, and calls
into `AuthContext`/`useAdmin` are untouched.**

- Ambient geo-themed backgrounds: drifting location-pin SVGs + radar "ping"
  rings (admin gets an additional slow radar-sweep for a command-center
  feel).
- Animated glassmorphism admin card: `backdrop-filter: blur(24px)` glass
  panel with a slowly shifting gradient border glow.
- Success state: an animated checkmark overlay plays for ~650ms after a
  successful login/signup, then navigation proceeds exactly as before.
- Error state: a short shake animation plays on validation/auth failures,
  in addition to the existing inline error banner.
- Fully responsive — reuses the existing mobile breakpoints already defined
  in `index.css` / `admin/index.css`.

### 3. Low database usage

Audited and confirmed already-minimal:

- A single shared `pg.Pool` (`backend/db/pool.js`) — no per-request
  connections anywhere in the codebase.
- Category list responses are cached in-process for 60s
  (`routes/categories.js`) and invalidated immediately on admin writes.
- Moving image/document storage to Cloudinary (above) removes all binary
  `BYTEA` traffic from Postgres for new uploads — the single biggest
  reduction, since large payloads no longer move through the DB connection
  or grow table size.
- Existing 30–60s fallback polling (used only as a backup alongside
  Socket.IO/SSE in a few admin pages and the chat widgets) was reviewed and
  left as-is — it's already conservative and removing it would risk
  breaking real-time updates when a socket connection drops.

### New/changed files

- `backend/services/cloudinaryStore.js` — new
- `backend/routes/categories.js` — icon upload now targets Cloudinary
- `backend/routes/verification.js` — certificate/video upload now targets
  Cloudinary; file-serving route supports both new (URL) and legacy
  (numeric id) records
- `backend/server.js` — Helmet CSP now allows `res.cloudinary.com` for
  images/media
- `backend/db/schema.sql` — comment update only (no destructive changes)
- `backend/package.json`, `backend/.env`, `backend/.env.example` —
  `cloudinary` dependency + credentials
- `frontend/src/pages/LoginPage.jsx`,
  `frontend/src/admin/pages/LoginPage.jsx` — visual redesign
- `frontend/src/admin/pages/VerificationPage.jsx` — file-preview URL helper
  now recognizes direct Cloudinary URLs

---

## Migrating from Neon to Supabase

GeoServe uses the plain `pg` driver (no Prisma), so there are no Prisma
migrations — the schema lives in `backend/db/schema.sql`, which the backend
applies automatically (idempotently) on every `npm start`. Nothing in the
schema is Neon-specific, so it runs unchanged on Supabase.

### 1. Create the Supabase project and get the connection string
Supabase Dashboard → **Connect** → **Session pooler** → copy the URI into
`backend/.env` as `DATABASE_URL` (replace `[YOUR-PASSWORD]`; URL-encode special
characters). Session pooler = port `5432`, IPv4-compatible, supports everything
GeoServe does. The transaction pooler (port `6543`) also works.

### 2. Create the tables on Supabase (pick one)
- **Just start the backend** — `cd backend && npm install && npm start` creates
  every table, index, constraint and the Row Level Security lock-down; or
  `npm run migrate` to do only that.
- **Or** paste `supabase/migrations/20260930000000_geoserve_init.sql` into the
  Supabase SQL Editor (or `supabase db push`). It is the same final schema as one
  file, for a fresh/empty database.

### 3. Copy your existing data from Neon (skip if starting fresh)
```bash
cd backend
# macOS / Linux
SOURCE_DATABASE_URL="postgresql://USER:PASS@YOUR-NEON-HOST/neondb?sslmode=require" \
  npm run copy:neon-to-supabase -- --dry-run     # compare row counts first
SOURCE_DATABASE_URL="…same…" npm run copy:neon-to-supabase
```
```powershell
# Windows PowerShell
$env:SOURCE_DATABASE_URL="postgresql://USER:PASS@YOUR-NEON-HOST/neondb?sslmode=require"
npm run copy:neon-to-supabase -- --dry-run
npm run copy:neon-to-supabase
```
The script only *reads* Neon, copies all 15 data tables in one transaction,
is safe to re-run, resets the `app_images` id sequence, and prints a row-count
comparison. (Prefer the classic route? `pg_dump --data-only --no-owner
--no-privileges` from Neon → `psql` into Supabase also works after step 2.)

### 4. Point the deployment at Supabase
Set `DATABASE_URL` in the Render dashboard (Environment) to the same Session
pooler string, redeploy, and check the logs for
`[DB Pool] ✓ Supabase connection established`.

### 5. After you have verified the app
Rotate/delete the old Neon credentials, and remove `SOURCE_DATABASE_URL`.

### What changed in the code
| File | Change |
|---|---|
| `backend/db/pool.js` | Supabase-aware connection: strips `sslmode` / `channel_binding` / `pgbouncer` from the URL (they would otherwise override the SSL settings, and Supabase's pooler rejects `channel_binding`), handles Supabase's own certificate authority, keep-alive, clearer errors. Neon/local URLs still work. |
| `backend/db/schema.sql` | Comments only, plus an idempotent block enabling Row Level Security on all 16 tables and revoking `anon`/`authenticated` access. Supabase publishes every `public` table through a REST API using a public key; without RLS your `users.password` hashes would be readable. The backend connects as the `postgres` role, which bypasses RLS, so it is unaffected. |
| `backend/db/migrate.js` | **Bug fix:** the admin-wallet step reset balance and totals to `0` on every start when `data/adminWallet.json` was missing (it is not shipped), which would have wiped the migrated wallet on every deploy. It is now skipped unless that legacy file exists. |
| `backend/.env`, `backend/.env.example` | Neon URL replaced with a Supabase placeholder; new optional `DB_SSL_*` and `SOURCE_DATABASE_URL`. |
| `backend/scripts/copy-neon-to-supabase.js`, `backend/package.json` | New one-time data copy tool and `copy:neon-to-supabase` script. |
| `supabase/migrations/…_geoserve_init.sql` | New: full final schema as one SQL file. |
| `render.yaml`, `README.md`, code comments, startup banner | Neon → Supabase wording; `DATABASE_URL` added to `render.yaml`. |

### What was tested
Against a local PostgreSQL 16 (not a live Supabase project): the schema and the
Supabase SQL file produce byte-identical schemas; the data copy script (BIGINT,
microsecond timestamps, JSONB, BYTEA, Tamil text, an older source schema, re-runs,
sequences); `npm start` + API calls; wallet preservation across restarts; the RLS
lock-down with simulated `anon`/`authenticated` roles; and the `pool.js` URL/SSL
handling for Supabase, Neon-style and local URLs. Not tested: a real Supabase
project, Supabase's pooler and certificate chain.
