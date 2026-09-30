-- ═══════════════════════════════════════════════════════════════════════════════
-- GeoServe — Supabase PostgreSQL schema (final state)
-- ═══════════════════════════════════════════════════════════════════════════════
-- Generated from backend/db/schema.sql after applying every incremental
-- ALTER TABLE in it, so this is the COMPLETE current schema in one file:
--   16 tables · primary keys · 2 unique constraints + 1 CHECK · 7 foreign keys ·
--   all secondary indexes (incl. partial and unique-partial indexes) · 1 sequence
--   · Row Level Security lock-down for Supabase's public Data API.
--
-- HOW TO USE
--   A) Fresh Supabase project → Dashboard → SQL Editor → paste this file → Run.
--      (Or `supabase db push` — it is already in supabase/migrations/.)
--   B) Or skip this file entirely: the backend applies the equivalent, fully
--      idempotent backend/db/schema.sql automatically on every `npm start`
--      (and via `npm run migrate`).
--
-- This file is meant to be run ONCE against an EMPTY database. Running it a
-- second time fails on "already exists" — use backend/db/schema.sql for
-- repeatable/idempotent runs.
--
-- Then create the seed row the app expects (the backend does this too):
--   INSERT INTO admin_wallet (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
-- (included at the bottom of this file)
-- ═══════════════════════════════════════════════════════════════════════════════

BEGIN;

CREATE TABLE public.admin_notifications (
    id text NOT NULL,
    type text DEFAULT 'info'::text NOT NULL,
    title text DEFAULT ''::text NOT NULL,
    message text DEFAULT ''::text NOT NULL,
    link text,
    read boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.admin_wallet (
    id integer DEFAULT 1 NOT NULL,
    balance double precision DEFAULT 0 NOT NULL,
    total_earned double precision DEFAULT 0 NOT NULL,
    total_bookings integer DEFAULT 0 NOT NULL,
    total_withdrawn double precision DEFAULT 0 NOT NULL,
    payout_account jsonb,
    updated_at timestamp with time zone
);

CREATE TABLE public.app_images (
    id bigint NOT NULL,
    owner_type text DEFAULT ''::text NOT NULL,
    owner_id text DEFAULT ''::text NOT NULL,
    mime_type text NOT NULL,
    original_name text DEFAULT ''::text NOT NULL,
    size_bytes integer DEFAULT 0 NOT NULL,
    data bytea NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE SEQUENCE public.app_images_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.app_images_id_seq OWNED BY public.app_images.id;

CREATE TABLE public.bookings (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    user_name text DEFAULT ''::text NOT NULL,
    worker_id bigint NOT NULL,
    worker_user_id bigint,
    worker_name text DEFAULT ''::text NOT NULL,
    category text DEFAULT ''::text NOT NULL,
    date text DEFAULT ''::text NOT NULL,
    notes text DEFAULT ''::text NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    duration double precision DEFAULT 1 NOT NULL,
    hourly_rate double precision DEFAULT 0 NOT NULL,
    service_cost double precision DEFAULT 0 NOT NULL,
    distance_cost double precision DEFAULT 0 NOT NULL,
    distance_km double precision DEFAULT 0 NOT NULL,
    distance_rate double precision DEFAULT 0 NOT NULL,
    platform_fee double precision DEFAULT 0 NOT NULL,
    cost double precision DEFAULT 0 NOT NULL,
    worker_payout double precision DEFAULT 0 NOT NULL,
    admin_commission double precision DEFAULT 0 NOT NULL,
    admin_transaction_id text,
    commission_status text DEFAULT 'pending'::text NOT NULL,
    split_details jsonb DEFAULT '{}'::jsonb NOT NULL,
    payment_status text DEFAULT 'unpaid'::text NOT NULL,
    payment_mode text DEFAULT 'pending'::text NOT NULL,
    transaction_id text,
    paid_at timestamp with time zone,
    user_lat double precision,
    user_lng double precision,
    user_phone text DEFAULT ''::text NOT NULL,
    user_address text DEFAULT ''::text NOT NULL,
    work_started_at timestamp with time zone,
    status_history jsonb DEFAULT '[]'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    customer_payment_ref text DEFAULT ''::text NOT NULL,
    user_name_en text DEFAULT ''::text NOT NULL,
    user_name_ta text DEFAULT ''::text NOT NULL,
    worker_name_en text DEFAULT ''::text NOT NULL,
    worker_name_ta text DEFAULT ''::text NOT NULL,
    is_rated boolean DEFAULT false NOT NULL,
    extra_hours double precision DEFAULT 0 NOT NULL,
    extra_charge double precision DEFAULT 0 NOT NULL,
    worker_marked_complete_at timestamp with time zone,
    cancellation_status text DEFAULT 'none'::text NOT NULL
);

CREATE TABLE public.cancellation_requests (
    id bigint NOT NULL,
    booking_id bigint NOT NULL,
    requested_by_id bigint NOT NULL,
    requested_by_role text NOT NULL,
    target_id bigint NOT NULL,
    target_role text NOT NULL,
    reason text DEFAULT ''::text NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    resolution_note text DEFAULT ''::text NOT NULL,
    resolved_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    resolved_at timestamp with time zone
);

CREATE TABLE public.categories (
    id bigint NOT NULL,
    name text NOT NULL,
    icon text DEFAULT 'cat-default'::text NOT NULL,
    icon_type text DEFAULT 'preset'::text NOT NULL,
    banner_color text,
    enabled boolean DEFAULT true NOT NULL,
    custom boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.history (
    id text NOT NULL,
    "timestamp" timestamp with time zone DEFAULT now() NOT NULL,
    type text DEFAULT ''::text NOT NULL,
    actor_id bigint,
    actor_name text DEFAULT ''::text NOT NULL,
    actor_email text DEFAULT ''::text NOT NULL,
    actor_role text DEFAULT ''::text NOT NULL,
    booking_id bigint,
    details text DEFAULT ''::text NOT NULL,
    worker_name text DEFAULT ''::text NOT NULL,
    category text DEFAULT ''::text NOT NULL,
    date text DEFAULT ''::text NOT NULL,
    cost double precision,
    status text DEFAULT ''::text NOT NULL
);

CREATE TABLE public.idempotency (
    key text NOT NULL,
    status text DEFAULT 'locked'::text NOT NULL,
    result jsonb,
    locked_at timestamp with time zone,
    completed_at timestamp with time zone
);

CREATE TABLE public.messages (
    id bigint NOT NULL,
    booking_id bigint NOT NULL,
    sender_id bigint NOT NULL,
    sender_name text DEFAULT ''::text NOT NULL,
    sender_role text DEFAULT 'user'::text NOT NULL,
    text text NOT NULL,
    read boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.payments (
    id bigint NOT NULL,
    booking_id bigint NOT NULL,
    user_id bigint NOT NULL,
    worker_id bigint NOT NULL,
    amount double precision NOT NULL,
    currency text DEFAULT 'INR'::text NOT NULL,
    razorpay_order_id text,
    razorpay_qr_code_id text,
    razorpay_payment_id text,
    qr_image_url text,
    status text DEFAULT 'created'::text NOT NULL,
    method text,
    close_by timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    paid_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.ratings (
    id bigint NOT NULL,
    booking_id bigint NOT NULL,
    worker_id bigint NOT NULL,
    user_id bigint NOT NULL,
    stars smallint NOT NULL,
    review text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ratings_stars_check CHECK (((stars >= 1) AND (stars <= 5)))
);

CREATE TABLE public.support_messages (
    id text NOT NULL,
    user_id bigint NOT NULL,
    user_name text DEFAULT ''::text NOT NULL,
    user_email text DEFAULT ''::text NOT NULL,
    text text NOT NULL,
    sender_role text DEFAULT 'user'::text NOT NULL,
    sender_id bigint,
    sender_name text DEFAULT ''::text NOT NULL,
    read_by_admin boolean DEFAULT false NOT NULL,
    read_by_user boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.users (
    id bigint NOT NULL,
    name text NOT NULL,
    email text NOT NULL,
    password text NOT NULL,
    role text DEFAULT 'user'::text NOT NULL,
    avatar text DEFAULT ''::text NOT NULL,
    lat double precision DEFAULT 0 NOT NULL,
    lng double precision DEFAULT 0 NOT NULL,
    pincode text DEFAULT ''::text NOT NULL,
    street text DEFAULT ''::text NOT NULL,
    phone text DEFAULT ''::text NOT NULL,
    referral_code text DEFAULT ''::text NOT NULL,
    loyalty_points integer DEFAULT 0 NOT NULL,
    last_seen_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone,
    name_en text DEFAULT ''::text NOT NULL,
    name_ta text DEFAULT ''::text NOT NULL
);

CREATE TABLE public.verifications (
    id bigint NOT NULL,
    worker_id bigint NOT NULL,
    worker_name text DEFAULT ''::text NOT NULL,
    worker_email text DEFAULT ''::text NOT NULL,
    worker_phone text DEFAULT ''::text NOT NULL,
    category_id bigint,
    certificate_file text,
    certificate_mimetype text,
    certificate_originalname text,
    work_video text,
    video_mimetype text,
    video_originalname text,
    verification_status text DEFAULT 'pending'::text NOT NULL,
    admin_approval_status text DEFAULT 'pending'::text NOT NULL,
    admin_notes text DEFAULT ''::text NOT NULL,
    reviewed_at timestamp with time zone,
    verification_submitted_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.wallet_transactions (
    id text NOT NULL,
    type text DEFAULT 'commission'::text NOT NULL,
    booking_id bigint,
    worker_id bigint,
    worker_name text DEFAULT ''::text NOT NULL,
    user_name text DEFAULT ''::text NOT NULL,
    category text DEFAULT ''::text NOT NULL,
    amount double precision DEFAULT 0 NOT NULL,
    worker_payout double precision DEFAULT 0 NOT NULL,
    service_cost double precision DEFAULT 0 NOT NULL,
    distance_cost double precision DEFAULT 0 NOT NULL,
    total_cost double precision DEFAULT 0 NOT NULL,
    commission_rate double precision DEFAULT 0.05 NOT NULL,
    status text DEFAULT 'credited'::text NOT NULL,
    mode text DEFAULT 'simulation'::text NOT NULL,
    credited_to jsonb,
    sent_to jsonb,
    note text DEFAULT ''::text NOT NULL,
    reference text,
    recorded_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.workers (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    name text NOT NULL,
    name_en text DEFAULT ''::text NOT NULL,
    name_ta text DEFAULT ''::text NOT NULL,
    email text DEFAULT ''::text NOT NULL,
    category_id bigint,
    phone text DEFAULT ''::text NOT NULL,
    aadhaar_number text DEFAULT ''::text NOT NULL,
    bio text DEFAULT ''::text NOT NULL,
    specialization text DEFAULT ''::text NOT NULL,
    experience text DEFAULT ''::text NOT NULL,
    years_of_exp integer DEFAULT 0 NOT NULL,
    skills jsonb DEFAULT '[]'::jsonb NOT NULL,
    lat double precision DEFAULT 0 NOT NULL,
    lng double precision DEFAULT 0 NOT NULL,
    pincode text DEFAULT ''::text NOT NULL,
    street text DEFAULT ''::text NOT NULL,
    avatar text DEFAULT ''::text NOT NULL,
    availability boolean DEFAULT true NOT NULL,
    approved boolean DEFAULT false NOT NULL,
    rating double precision DEFAULT 0 NOT NULL,
    jobs_completed integer DEFAULT 0 NOT NULL,
    hourly_rate double precision DEFAULT 500 NOT NULL,
    payout_account jsonb DEFAULT '{}'::jsonb NOT NULL,
    verification_status text DEFAULT 'unverified'::text NOT NULL,
    admin_approval_status text DEFAULT 'none'::text NOT NULL,
    verification_submitted_at timestamp with time zone,
    last_seen_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone,
    pricing jsonb DEFAULT '{}'::jsonb NOT NULL,
    total_ratings integer DEFAULT 0 NOT NULL
);

ALTER TABLE ONLY public.app_images ALTER COLUMN id SET DEFAULT nextval('public.app_images_id_seq'::regclass);

ALTER TABLE ONLY public.admin_notifications
    ADD CONSTRAINT admin_notifications_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.admin_wallet
    ADD CONSTRAINT admin_wallet_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.app_images
    ADD CONSTRAINT app_images_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.bookings
    ADD CONSTRAINT bookings_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.cancellation_requests
    ADD CONSTRAINT cancellation_requests_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_name_key UNIQUE (name);

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.history
    ADD CONSTRAINT history_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.idempotency
    ADD CONSTRAINT idempotency_pkey PRIMARY KEY (key);

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.ratings
    ADD CONSTRAINT ratings_booking_id_key UNIQUE (booking_id);

ALTER TABLE ONLY public.ratings
    ADD CONSTRAINT ratings_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.support_messages
    ADD CONSTRAINT support_messages_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.verifications
    ADD CONSTRAINT verifications_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.wallet_transactions
    ADD CONSTRAINT wallet_transactions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.workers
    ADD CONSTRAINT workers_pkey PRIMARY KEY (id);

CREATE INDEX admin_notif_read_idx ON public.admin_notifications USING btree (read, created_at DESC);

CREATE INDEX bookings_commission_status_idx ON public.bookings USING btree (commission_status);

CREATE INDEX bookings_created_at_idx ON public.bookings USING btree (created_at DESC);

CREATE INDEX bookings_status_idx ON public.bookings USING btree (status);

CREATE INDEX bookings_user_id_idx ON public.bookings USING btree (user_id);

CREATE INDEX bookings_worker_id_idx ON public.bookings USING btree (worker_id);

CREATE INDEX bookings_worker_user_id_idx ON public.bookings USING btree (worker_user_id);

CREATE INDEX cancellation_requests_booking_idx ON public.cancellation_requests USING btree (booking_id);

CREATE UNIQUE INDEX cancellation_requests_one_pending_idx ON public.cancellation_requests USING btree (booking_id) WHERE (status = 'pending'::text);

CREATE INDEX cancellation_requests_target_idx ON public.cancellation_requests USING btree (target_id, status);

CREATE INDEX history_actor_id_idx ON public.history USING btree (actor_id);

CREATE INDEX history_booking_id_idx ON public.history USING btree (booking_id);

CREATE INDEX history_timestamp_idx ON public.history USING btree ("timestamp" DESC);

CREATE INDEX history_type_idx ON public.history USING btree (type);

CREATE INDEX idx_app_images_owner ON public.app_images USING btree (owner_type, owner_id);

CREATE INDEX messages_booking_id_idx ON public.messages USING btree (booking_id, created_at);

CREATE INDEX messages_unread_idx ON public.messages USING btree (booking_id, sender_id, read) WHERE (read = false);

CREATE INDEX payments_booking_idx ON public.payments USING btree (booking_id);

CREATE UNIQUE INDEX payments_one_open_per_booking_idx ON public.payments USING btree (booking_id) WHERE (status = ANY (ARRAY['created'::text, 'pending'::text]));

CREATE UNIQUE INDEX payments_qr_code_idx ON public.payments USING btree (razorpay_qr_code_id) WHERE (razorpay_qr_code_id IS NOT NULL);

CREATE INDEX payments_status_idx ON public.payments USING btree (status);

CREATE INDEX payments_worker_idx ON public.payments USING btree (worker_id);

CREATE INDEX ratings_user_id_idx ON public.ratings USING btree (user_id);

CREATE INDEX ratings_worker_id_idx ON public.ratings USING btree (worker_id);

CREATE INDEX support_unread_admin_idx ON public.support_messages USING btree (read_by_admin) WHERE ((read_by_admin = false) AND (sender_role = 'user'::text));

CREATE INDEX support_user_id_idx ON public.support_messages USING btree (user_id, created_at);

CREATE INDEX users_last_seen_idx ON public.users USING btree (last_seen_at DESC NULLS LAST);

CREATE INDEX users_role_idx ON public.users USING btree (role);

CREATE INDEX verifications_status_idx ON public.verifications USING btree (verification_status);

CREATE INDEX verifications_worker_id_idx ON public.verifications USING btree (worker_id);

CREATE INDEX wallet_booking_id_idx ON public.wallet_transactions USING btree (booking_id);

CREATE INDEX wallet_created_at_idx ON public.wallet_transactions USING btree (created_at DESC);

CREATE INDEX wallet_status_idx ON public.wallet_transactions USING btree (status);

CREATE INDEX wallet_type_created_idx ON public.wallet_transactions USING btree (type, created_at DESC);

CREATE INDEX wallet_type_idx ON public.wallet_transactions USING btree (type);

CREATE INDEX workers_approval_status_idx ON public.workers USING btree (admin_approval_status);

CREATE INDEX workers_approved_avail_idx ON public.workers USING btree (approved, availability) WHERE ((approved = true) AND (availability = true));

CREATE INDEX workers_category_id_idx ON public.workers USING btree (category_id);

CREATE INDEX workers_pincode_idx ON public.workers USING btree (pincode);

CREATE INDEX workers_user_id_idx ON public.workers USING btree (user_id);

CREATE INDEX workers_verification_idx ON public.workers USING btree (verification_status);

ALTER TABLE ONLY public.cancellation_requests
    ADD CONSTRAINT cancellation_requests_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES public.bookings(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES public.bookings(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.ratings
    ADD CONSTRAINT ratings_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES public.bookings(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.ratings
    ADD CONSTRAINT ratings_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.ratings
    ADD CONSTRAINT ratings_worker_id_fkey FOREIGN KEY (worker_id) REFERENCES public.workers(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.workers
    ADD CONSTRAINT workers_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.categories(id);

ALTER TABLE ONLY public.workers
    ADD CONSTRAINT workers_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE public.admin_notifications ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.admin_wallet ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.app_images ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.cancellation_requests ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.history ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.idempotency ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.ratings ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.verifications ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.workers ENABLE ROW LEVEL SECURITY;

-- The app expects exactly one admin_wallet row.
INSERT INTO public.admin_wallet (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ═══════════════════════════════════════════════════════════════════════════════
-- SUPABASE: LOCK DOWN THE AUTO-GENERATED DATA API (PostgREST)
-- ═══════════════════════════════════════════════════════════════════════════════
-- Supabase exposes every table in the "public" schema through its REST/GraphQL
-- Data API, callable with the public "anon" key. GeoServe never uses that API —
-- the Express backend talks to Postgres directly over a normal connection (the
-- "postgres" role, which bypasses RLS). Enabling Row Level Security with NO
-- policies makes every table invisible to anon/authenticated API callers
-- (users.password hashes, payout accounts, etc.) without affecting the backend.
--
-- Idempotent, and harmless on non-Supabase Postgres (the role checks are guarded).
DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    'users','categories','workers','bookings','app_images','messages',
    'verifications','support_messages','admin_notifications','admin_wallet',
    'wallet_transactions','history','idempotency','ratings',
    'cancellation_requests','payments'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
               WHERE n.nspname = 'public' AND c.relname = t AND c.relkind = 'r' AND NOT c.relrowsecurity) THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    END IF;
  END LOOP;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM anon';
    EXECUTE 'REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES    FROM anon';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM authenticated';
    EXECUTE 'REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM authenticated';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES    FROM authenticated';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM authenticated';
  END IF;
END $$;

COMMIT;
