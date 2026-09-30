-- ═══════════════════════════════════════════════════════════════════════════════
-- GeoServe — seed data (categories, Admin Portal login, dummy users & workers)
-- ═══════════════════════════════════════════════════════════════════════════════
-- Safe to run repeatedly (idempotent) AFTER the schema exists (backend/db/schema.sql
-- or supabase/migrations/…_geoserve_init.sql). Run it either way:
--   • Supabase → SQL Editor → paste this file → Run
--   • or: cd backend && npm run seed
--
-- Login credentials (passwords are stored as bcrypt hashes, never plaintext)
--   Admin Portal (/admin/login) : geoserve@gmail.com / Geoserve@2026
--   Users   (10 accounts)        : <email below>      / User@123
--   Workers (12 accounts)        : <email below>      / Worker@123
--
-- DEMO DATA ONLY — remove or change these accounts before going to production.
-- ═══════════════════════════════════════════════════════════════════════════════

BEGIN;

-- ── 1. Admin Portal account ──────────────────────────────────────────────────
-- If the old default admin (admin@gmail.com) exists, convert it in place so any
-- history/support rows that reference its id keep working.
UPDATE users
   SET email = 'geoserve@gmail.com', updated_at = NOW()
 WHERE role = 'admin'
   AND email = 'admin@gmail.com'
   AND NOT EXISTS (SELECT 1 FROM users WHERE email = 'geoserve@gmail.com');

INSERT INTO users (id, name, email, password, role, avatar, lat, lng, pincode, street, phone, name_en, name_ta, created_at)
VALUES (9000001, 'GeoServe Admin', 'geoserve@gmail.com', '$2b$10$tyrm.13xuaK.i3RPoInL9eLJkjlQtcl03ZBJxczdtkd7GAIMXeIYe', 'admin', '', 13.0827, 80.2707, '600001', 'GeoServe HQ, Chennai', '9840000000', 'GeoServe Admin', '', NOW())
ON CONFLICT (email) DO UPDATE
   SET password = EXCLUDED.password, role = 'admin', name = EXCLUDED.name,
       name_en = EXCLUDED.name_en, updated_at = NOW();

-- Only one admin account should exist: demote any other admin so the Admin Portal
-- login is exactly geoserve@gmail.com.
UPDATE users SET role = 'user' WHERE role = 'admin' AND email <> 'geoserve@gmail.com';

-- ── 2. Service categories ────────────────────────────────────────────────────
INSERT INTO categories (id, name, icon, icon_type, enabled, custom) VALUES
  (1, 'Plumber', 'cat-plumber', 'preset', TRUE, FALSE),
  (2, 'Electrician', 'cat-electrician', 'preset', TRUE, FALSE),
  (3, 'Carpenter', 'cat-carpenter', 'preset', TRUE, FALSE),
  (4, 'Painter', 'cat-painter', 'preset', TRUE, FALSE),
  (5, 'Cleaner', 'cat-cleaner', 'preset', TRUE, FALSE),
  (6, 'AC Technician', 'cat-ac', 'preset', TRUE, FALSE),
  (7, 'Mechanic', 'cat-mechanic', 'preset', TRUE, FALSE),
  (8, 'Gardener', 'cat-gardener', 'preset', TRUE, FALSE)
ON CONFLICT (name) DO NOTHING;

-- ── 3. Dummy customer accounts (password: User@123) ─────────────────────────
INSERT INTO users (id, name, email, password, role, avatar, lat, lng, pincode, street, phone, name_en, name_ta, last_seen_at, created_at) VALUES
  (1001, 'Alice Thomas', 'alice@gmail.com', '$2b$10$uC2.e08wQJWua9/G6SNNXOB71tes3bMn4j5gxdM/nkNMUZabKh4La', 'user', '', 13.0674, 80.2376, '600008', '12, Egmore High Road', '9840011001', 'Alice Thomas', 'ஆலிஸ் தாமஸ்', NOW(), NOW()),
  (1002, 'Arun Kumar', 'arun.kumar@gmail.com', '$2b$10$uC2.e08wQJWua9/G6SNNXOB71tes3bMn4j5gxdM/nkNMUZabKh4La', 'user', '', 13.0418, 80.2341, '600017', '45, Usman Road, T Nagar', '9840011002', 'Arun Kumar', 'அருண் குமார்', NOW(), NOW()),
  (1003, 'Priya Lakshmi', 'priya.lakshmi@gmail.com', '$2b$10$uC2.e08wQJWua9/G6SNNXOB71tes3bMn4j5gxdM/nkNMUZabKh4La', 'user', '', 13.0067, 80.257, '600020', '8, Gandhi Nagar, Adyar', '9840011003', 'Priya Lakshmi', 'பிரியா லட்சுமி', NOW(), NOW()),
  (1004, 'Karthik Raja', 'karthik.raja@gmail.com', '$2b$10$uC2.e08wQJWua9/G6SNNXOB71tes3bMn4j5gxdM/nkNMUZabKh4La', 'user', '', 13.085, 80.2101, '600040', '221, 2nd Avenue, Anna Nagar', '9840011004', 'Karthik Raja', 'கார்த்திக் ராஜா', NOW(), NOW()),
  (1005, 'Divya Bharathi', 'divya.bharathi@gmail.com', '$2b$10$uC2.e08wQJWua9/G6SNNXOB71tes3bMn4j5gxdM/nkNMUZabKh4La', 'user', '', 12.9815, 80.218, '600042', '17, Taramani Link Road, Velachery', '9840011005', 'Divya Bharathi', 'திவ்யா பாரதி', NOW(), NOW()),
  (1006, 'Suresh Babu', 'suresh.babu@gmail.com', '$2b$10$uC2.e08wQJWua9/G6SNNXOB71tes3bMn4j5gxdM/nkNMUZabKh4La', 'user', '', 12.9249, 80.1, '600045', '33, GST Road, Tambaram', '9840011006', 'Suresh Babu', 'சுரேஷ் பாபு', NOW(), NOW()),
  (1007, 'Meena Kumari', 'meena.kumari@gmail.com', '$2b$10$uC2.e08wQJWua9/G6SNNXOB71tes3bMn4j5gxdM/nkNMUZabKh4La', 'user', '', 13.0339, 80.2619, '600004', '5, Kutchery Road, Mylapore', '9840011007', 'Meena Kumari', 'மீனா குமாரி', NOW(), NOW()),
  (1008, 'Vignesh Ram', 'vignesh.ram@gmail.com', '$2b$10$uC2.e08wQJWua9/G6SNNXOB71tes3bMn4j5gxdM/nkNMUZabKh4La', 'user', '', 13.0382, 80.1565, '600116', '61, Mount Poonamallee Road, Porur', '9840011008', 'Vignesh Ram', 'விக்னேஷ் ராம்', NOW(), NOW()),
  (1009, 'Anitha Selvam', 'anitha.selvam@gmail.com', '$2b$10$uC2.e08wQJWua9/G6SNNXOB71tes3bMn4j5gxdM/nkNMUZabKh4La', 'user', '', 13.0827, 80.241, '600010', '14, Poonamallee High Road, Kilpauk', '9840011009', 'Anitha Selvam', 'அனிதா செல்வம்', NOW(), NOW()),
  (1010, 'Harish Narayanan', 'harish.narayanan@gmail.com', '$2b$10$uC2.e08wQJWua9/G6SNNXOB71tes3bMn4j5gxdM/nkNMUZabKh4La', 'user', '', 13.1143, 80.2329, '600011', '9, Perambur Barracks Road', '9840011010', 'Harish Narayanan', 'ஹரிஷ் நாராயணன்', NOW(), NOW())
ON CONFLICT (email) DO UPDATE
   SET password = EXCLUDED.password, name = EXCLUDED.name, name_en = EXCLUDED.name_en,
       name_ta = EXCLUDED.name_ta, lat = EXCLUDED.lat, lng = EXCLUDED.lng,
       pincode = EXCLUDED.pincode, street = EXCLUDED.street, phone = EXCLUDED.phone;

-- ── 4. Dummy worker login accounts (password: Worker@123) ───────────────────
INSERT INTO users (id, name, email, password, role, avatar, lat, lng, pincode, street, phone, name_en, name_ta, last_seen_at, created_at) VALUES
  (2001, 'Rajesh Kumar', 'rajesh@gmail.com', '$2b$10$CcbOmmMGZ5Nw.XiVCXoxz.SmRhg6U5BxK678Em0AMPBDNiVsKS3qu', 'worker', '', 13.05, 80.2121, '600030', '3, Nelson Manickam Road, Aminjikarai', '9841022001', 'Rajesh Kumar', 'ராஜேஷ் குமார்', NOW(), NOW()),
  (2002, 'Senthil Kumar', 'senthil.kumar@gmail.com', '$2b$10$CcbOmmMGZ5Nw.XiVCXoxz.SmRhg6U5BxK678Em0AMPBDNiVsKS3qu', 'worker', '', 13.0604, 80.2496, '600014', '27, Royapettah High Road', '9841022002', 'Senthil Kumar', 'செந்தில் குமார்', NOW(), NOW()),
  (2003, 'Murugan Selvaraj', 'murugan.s@gmail.com', '$2b$10$CcbOmmMGZ5Nw.XiVCXoxz.SmRhg6U5BxK678Em0AMPBDNiVsKS3qu', 'worker', '', 13.0287, 80.1802, '600032', '19, Guindy Industrial Estate Road', '9841022003', 'Murugan Selvaraj', 'முருகன் செல்வராஜ்', NOW(), NOW()),
  (2004, 'Ganesh Prabhu', 'ganesh.p@gmail.com', '$2b$10$CcbOmmMGZ5Nw.XiVCXoxz.SmRhg6U5BxK678Em0AMPBDNiVsKS3qu', 'worker', '', 13.0109, 80.2242, '600085', '41, Sardar Patel Road, Adyar', '9841022004', 'Ganesh Prabhu', 'கணேஷ் பிரபு', NOW(), NOW()),
  (2005, 'Lakshmi Devi', 'lakshmi.devi@gmail.com', '$2b$10$CcbOmmMGZ5Nw.XiVCXoxz.SmRhg6U5BxK678Em0AMPBDNiVsKS3qu', 'worker', '', 12.9905, 80.2107, '600042', '6, Bharathidasan Salai, Velachery', '9841022005', 'Lakshmi Devi', 'லட்சுமி தேவி', NOW(), NOW()),
  (2006, 'Bala Subramani', 'bala.subramani@gmail.com', '$2b$10$CcbOmmMGZ5Nw.XiVCXoxz.SmRhg6U5BxK678Em0AMPBDNiVsKS3qu', 'worker', '', 13.0723, 80.2604, '600001', '88, Rajaji Salai, Parrys', '9841022006', 'Bala Subramani', 'பாலா சுப்ரமணி', NOW(), NOW()),
  (2007, 'Ravi Chandran', 'ravi.chandran@gmail.com', '$2b$10$CcbOmmMGZ5Nw.XiVCXoxz.SmRhg6U5BxK678Em0AMPBDNiVsKS3qu', 'worker', '', 12.9516, 80.1462, '600044', '52, Pallavaram-Thoraipakkam Road, Chromepet', '9841022007', 'Ravi Chandran', 'ரவி சந்திரன்', NOW(), NOW()),
  (2008, 'Selvi Muthu', 'selvi.muthu@gmail.com', '$2b$10$CcbOmmMGZ5Nw.XiVCXoxz.SmRhg6U5BxK678Em0AMPBDNiVsKS3qu', 'worker', '', 13.0632, 80.2812, '600028', '14, Santhome High Road, RA Puram', '9841022008', 'Selvi Muthu', 'செல்வி முத்து', NOW(), NOW()),
  (2009, 'Manoj Kumar', 'manoj.kumar@gmail.com', '$2b$10$CcbOmmMGZ5Nw.XiVCXoxz.SmRhg6U5BxK678Em0AMPBDNiVsKS3qu', 'worker', '', 13.1007, 80.2867, '600021', '23, Tiruvottiyur High Road', '9841022009', 'Manoj Kumar', 'மனோஜ் குமார்', NOW(), NOW()),
  (2010, 'Dinesh Raj', 'dinesh.raj@gmail.com', '$2b$10$CcbOmmMGZ5Nw.XiVCXoxz.SmRhg6U5BxK678Em0AMPBDNiVsKS3qu', 'worker', '', 13.0958, 80.1899, '600050', '36, Ambattur Industrial Estate Road', '9841022010', 'Dinesh Raj', 'தினேஷ் ராஜ்', NOW(), NOW()),
  (2011, 'Kavitha Rani', 'kavitha.rani@gmail.com', '$2b$10$CcbOmmMGZ5Nw.XiVCXoxz.SmRhg6U5BxK678Em0AMPBDNiVsKS3qu', 'worker', '', 13.0189, 80.2038, '600083', '10, Ashok Nagar 4th Avenue', '9841022011', 'Kavitha Rani', 'கவிதா ராணி', NOW(), NOW()),
  (2012, 'Prakash Venkat', 'prakash.v@gmail.com', '$2b$10$CcbOmmMGZ5Nw.XiVCXoxz.SmRhg6U5BxK678Em0AMPBDNiVsKS3qu', 'worker', '', 12.901, 80.2279, '600119', '77, OMR, Sholinganallur', '9841022012', 'Prakash Venkat', 'பிரகாஷ் வெங்கட்', NOW(), NOW())
ON CONFLICT (email) DO UPDATE
   SET password = EXCLUDED.password, name = EXCLUDED.name, name_en = EXCLUDED.name_en,
       name_ta = EXCLUDED.name_ta, lat = EXCLUDED.lat, lng = EXCLUDED.lng,
       pincode = EXCLUDED.pincode, street = EXCLUDED.street, phone = EXCLUDED.phone;

-- ── 5. Worker profiles (approved + verified so they appear on the map/search) ──
-- user_id / category_id are looked up by email / category name, so this still
-- works if the users/categories already existed with different ids.
INSERT INTO workers (id, user_id, name, name_en, name_ta, email, category_id, phone, aadhaar_number, bio,
  specialization, experience, years_of_exp, skills, lat, lng, pincode, street, avatar, availability, approved,
  rating, jobs_completed, total_ratings, hourly_rate, payout_account, pricing, verification_status,
  admin_approval_status, verification_submitted_at, last_seen_at, created_at)
SELECT v.id, u.id, v.name, v.name, v.name_ta, v.email, c.id, v.phone, v.aadhaar, v.bio,
  v.spec, v.years || ' years experience', v.years, v.skills::jsonb, v.lat, v.lng, v.pincode, v.street, '', v.avail, TRUE,
  v.rating, v.jobs, v.ratings, v.rate, '{}'::jsonb, '{}'::jsonb, 'verified',
  'approved', NOW(), NOW(), NOW()
FROM (VALUES
  (3001::bigint, 'Rajesh Kumar', 'ராஜேஷ் குமார்', 'rajesh@gmail.com', 'Plumber', '9841022001', '999900001001', 'Licensed plumber with 9 years of experience in homes and apartments across Chennai.', 'Leak repair & pipe fitting', 9, '["Pipe fitting","Leak repair","Bathroom fittings","Water tank cleaning"]', 13.05::float8, 80.2121::float8, '600030', '3, Nelson Manickam Road, Aminjikarai', true, 4.8::float8, 214, 96, 450::float8),
  (3002::bigint, 'Senthil Kumar', 'செந்தில் குமார்', 'senthil.kumar@gmail.com', 'Electrician', '9841022002', '999900001002', 'Certified electrician handling residential and small commercial wiring.', 'House wiring & fault finding', 12, '["House wiring","MCB & DB repair","Inverter setup","Fan & light fitting"]', 13.0604::float8, 80.2496::float8, '600014', '27, Royapettah High Road', true, 4.9::float8, 342, 151, 550::float8),
  (3003::bigint, 'Murugan Selvaraj', 'முருகன் செல்வராஜ்', 'murugan.s@gmail.com', 'Carpenter', '9841022003', '999900001003', 'Master carpenter — custom wardrobes, modular kitchens and quick repairs.', 'Custom furniture & door repair', 15, '["Wardrobes","Modular kitchen","Door & window repair","Polishing"]', 13.0287::float8, 80.1802::float8, '600032', '19, Guindy Industrial Estate Road', true, 4.7::float8, 188, 74, 600::float8),
  (3004::bigint, 'Ganesh Prabhu', 'கணேஷ் பிரபு', 'ganesh.p@gmail.com', 'Painter', '9841022004', '999900001004', 'Neat, on-time painter for apartments and independent houses.', 'Interior & exterior painting', 8, '["Interior painting","Texture finish","Waterproofing","Wall putty"]', 13.0109::float8, 80.2242::float8, '600085', '41, Sardar Patel Road, Adyar', true, 4.6::float8, 131, 58, 400::float8),
  (3005::bigint, 'Lakshmi Devi', 'லட்சுமி தேவி', 'lakshmi.devi@gmail.com', 'Cleaner', '9841022005', '999900001005', 'Professional home cleaning with eco-friendly products.', 'Deep home cleaning', 6, '["Deep cleaning","Kitchen cleaning","Bathroom cleaning","Sofa shampooing"]', 12.9905::float8, 80.2107::float8, '600042', '6, Bharathidasan Salai, Velachery', true, 4.8::float8, 276, 120, 350::float8),
  (3006::bigint, 'Bala Subramani', 'பாலா சுப்ரமணி', 'bala.subramani@gmail.com', 'AC Technician', '9841022006', '999900001006', 'AC technician for all major brands — installation, servicing and repairs.', 'AC service & gas refill', 10, '["AC installation","Gas refill","Jet-wash service","Split & window AC repair"]', 13.0723::float8, 80.2604::float8, '600001', '88, Rajaji Salai, Parrys', true, 4.9::float8, 305, 133, 650::float8),
  (3007::bigint, 'Ravi Chandran', 'ரவி சந்திரன்', 'ravi.chandran@gmail.com', 'Mechanic', '9841022007', '999900001007', 'Doorstep vehicle mechanic — quick diagnosis and repair.', 'Two-wheeler & car repair at home', 11, '["Engine tune-up","Brake service","Battery replacement","Doorstep servicing"]', 12.9516::float8, 80.1462::float8, '600044', '52, Pallavaram-Thoraipakkam Road, Chromepet', false, 4.5::float8, 167, 63, 500::float8),
  (3008::bigint, 'Selvi Muthu', 'செல்வி முத்து', 'selvi.muthu@gmail.com', 'Gardener', '9841022008', '999900001008', 'Gardener who makes balconies, terraces and lawns thrive.', 'Garden design & maintenance', 7, '["Lawn care","Terrace gardens","Plant pruning","Landscaping"]', 13.0632::float8, 80.2812::float8, '600028', '14, Santhome High Road, RA Puram', true, 4.7::float8, 98, 41, 380::float8),
  (3009::bigint, 'Manoj Kumar', 'மனோஜ் குமார்', 'manoj.kumar@gmail.com', 'Plumber', '9841022009', '999900001009', 'Fast drainage and plumbing fixes with transparent pricing.', 'Drainage & motor repair', 5, '["Drain cleaning","Motor repair","Water heater fitting","Tap replacement"]', 13.1007::float8, 80.2867::float8, '600021', '23, Tiruvottiyur High Road', true, 4.4::float8, 86, 35, 420::float8),
  (3010::bigint, 'Dinesh Raj', 'தினேஷ் ராஜ்', 'dinesh.raj@gmail.com', 'Electrician', '9841022010', '999900001010', 'Electrician for appliances, CCTV and solar installations.', 'Appliance & solar wiring', 8, '["Appliance repair","Solar wiring","CCTV wiring","Geyser fitting"]', 13.0958::float8, 80.1899::float8, '600050', '36, Ambattur Industrial Estate Road', true, 4.6::float8, 143, 59, 520::float8),
  (3011::bigint, 'Kavitha Rani', 'கவிதா ராணி', 'kavitha.rani@gmail.com', 'Cleaner', '9841022011', '999900001011', 'Reliable cleaning crew lead for flats, offices and shops.', 'Move-in / move-out cleaning', 4, '["Move-in cleaning","Window cleaning","Floor scrubbing","Office cleaning"]', 13.0189::float8, 80.2038::float8, '600083', '10, Ashok Nagar 4th Avenue', true, 4.5::float8, 72, 30, 320::float8),
  (3012::bigint, 'Prakash Venkat', 'பிரகாஷ் வெங்கட்', 'prakash.v@gmail.com', 'Carpenter', '9841022012', '999900001012', 'Carpenter for furniture assembly, repairs and interior woodwork.', 'Furniture assembly & repair', 9, '["Furniture assembly","Cot & sofa repair","False ceiling","Kitchen cabinets"]', 12.901::float8, 80.2279::float8, '600119', '77, OMR, Sholinganallur', true, 4.6::float8, 121, 52, 480::float8)
) AS v(id, name, name_ta, email, cat_name, phone, aadhaar, bio, spec, years, skills, lat, lng, pincode, street, avail, rating, jobs, ratings, rate)
JOIN users u      ON u.email = v.email
JOIN categories c ON c.name  = v.cat_name
ON CONFLICT (id) DO UPDATE
   SET user_id = EXCLUDED.user_id, category_id = EXCLUDED.category_id, bio = EXCLUDED.bio,
       specialization = EXCLUDED.specialization, skills = EXCLUDED.skills, hourly_rate = EXCLUDED.hourly_rate,
       lat = EXCLUDED.lat, lng = EXCLUDED.lng, pincode = EXCLUDED.pincode, street = EXCLUDED.street,
       approved = TRUE, verification_status = 'verified', admin_approval_status = 'approved',
       availability = EXCLUDED.availability;

-- Make sure the singleton admin wallet row exists (the backend also does this).
INSERT INTO admin_wallet (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

COMMIT;
