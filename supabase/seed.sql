-- ============================================================================
-- IEDC EventHub — Development-Only Sample Seed Script (Supabase PostgreSQL)
--
-- WARNING:
--   - NEVER run this script against a production database!
--   - Contains ONLY generic [PLACEHOLDER] / sample development records.
--   - All inserted rows are flagged with `is_sample = true` so they can be
--     cleanly removed without affecting live data, settings, or admins.
--   - Disabled by default in supabase/config.toml (`[db.seed] enabled = false`).
--   - Run explicitly in development only:
--       psql "$DATABASE_URL" -v ALLOW_DEV_SEED=true -f supabase/seed.sql
-- ============================================================================

DO $$
DECLARE
  v_ev1_id uuid := '11111111-1111-4111-8111-111111111101';
  v_ev2_id uuid := '11111111-1111-4111-8111-111111111102';
  v_t1_id uuid := '22222222-2222-4222-8222-222222222201';
  v_t2_id uuid := '22222222-2222-4222-8222-222222222202';
  v_t3_id uuid := '22222222-2222-4222-8222-222222222203';
  v_r1_id uuid := '33333333-3333-4333-8333-333333333301';
  v_r2_id uuid := '33333333-3333-4333-8333-333333333302';
  v_r3_id uuid := '33333333-3333-4333-8333-333333333303';
  v_cfg_id uuid;
BEGIN
  -- Idempotently reset prior sample records only
  DELETE FROM public.payment_submissions WHERE is_sample = true;
  DELETE FROM public.registrations WHERE is_sample = true;
  DELETE FROM public.participants WHERE is_sample = true;
  DELETE FROM public.teams WHERE is_sample = true;
  DELETE FROM public.announcements WHERE is_sample = true;
  DELETE FROM public.events WHERE is_sample = true;

  -- Sample Event 1: Paid hackathon placeholder record
  INSERT INTO public.events (
    id, slug, title, tagline, description, category, status,
    date_label, venue, mode, team_size_min, team_size_max, team_size_label,
    registration_fee, registration_fee_label, max_teams, registration_open,
    rules, schedule, prizes, sponsors, tracks, faqs, is_featured, is_sample
  ) VALUES (
    v_ev1_id,
    'sample-flagship-hackathon',
    '[EVENT_NAME] — Sample Flagship Track',
    '[EVENT_TAGLINE] (Sample Development Record)',
    'Clearly labeled sample event created by supabase/seed.sql. Replace all placeholder tokens or delete sample records before production launch.',
    'Hackathon',
    'published',
    '[EVENT_DATE]',
    '[EVENT_VENUE]',
    'Offline',
    2,
    4,
    '2–4 members (Sample)',
    500.00,
    'INR 500 (Sample Dummy Fee)',
    60,
    true,
    '[{"title":"[RULE_TITLE_1]","description":"Replace with your official participation rule."},{"title":"[RULE_TITLE_2]","description":"Replace with your originality and code-of-conduct policy."}]'::jsonb,
    '[{"day":"Day 1","time":"[TIME_SLOT_1]","title":"Check-in & Inauguration","description":"Placeholder schedule entry.","location":"[EVENT_VENUE]"},{"day":"Day 2","time":"[TIME_SLOT_2]","title":"Demos & Closing Ceremony","description":"Placeholder schedule entry.","location":"[EVENT_VENUE]"}]'::jsonb,
    '[{"rank":"1st Place","title":"Winner","amount":"[PRIZE_1ST]","description":"Configure actual prize details in Admin Dashboard."},{"rank":"2nd Place","title":"First Runner-Up","amount":"[PRIZE_2ND]","description":"Configure actual prize details in Admin Dashboard."}]'::jsonb,
    '[{"name":"[SPONSOR_NAME_1]","tier":"Title Partner"},{"name":"[SPONSOR_NAME_2]","tier":"Community Partner"}]'::jsonb,
    '[{"name":"[TRACK_NAME_1]","description":"Placeholder innovation domain."},{"name":"[TRACK_NAME_2]","description":"Placeholder innovation domain."}]'::jsonb,
    '[{"question":"How do I replace sample data?","answer":"Use Admin Dashboard -> Settings, Events, and Template & Data."}]'::jsonb,
    true,
    true
  );

  -- Sample Event 2: Free workshop placeholder record
  INSERT INTO public.events (
    id, slug, title, tagline, description, category, status,
    date_label, venue, mode, team_size_min, team_size_max, team_size_label,
    registration_fee, registration_fee_label, max_teams, registration_open,
    is_featured, is_sample
  ) VALUES (
    v_ev2_id,
    'sample-ideation-workshop',
    '[SAMPLE_WORKSHOP_NAME]',
    'Sample free-registration side event',
    'Sample development record demonstrating zero-fee registration flow without manual payment upload.',
    'Workshop',
    'published',
    '[EVENT_DATE]',
    '[EVENT_VENUE]',
    'Hybrid',
    1,
    2,
    '1–2 members (Sample)',
    0.00,
    'Free (Sample)',
    40,
    true,
    false,
    true
  );

  -- Sample Announcements
  INSERT INTO public.announcements (event_id, title, body, priority, published, pinned, is_sample)
  VALUES
    (NULL, '[SAMPLE] Template Mode Active — Configure Event Details', 'All event names, dates, fees, and payment details shown here are development placeholders.', 'important', true, true, true),
    (v_ev1_id, '[SAMPLE] Manual Payment Verification Enabled', 'Development payment submissions use dummy configuration only. Never transfer real funds.', 'info', true, false, true),
    (v_ev2_id, '[SAMPLE] Free Registration Flow Available', 'Use this sample workshop event to verify zero-fee instant confirmations.', 'info', true, false, true);

  SELECT id INTO v_cfg_id FROM public.payment_configs WHERE active = true ORDER BY (event_id IS NULL) DESC LIMIT 1;

  -- Sample Team 1 (pending payment review)
  INSERT INTO public.teams (id, event_id, team_code, name, institution, track, is_sample)
  VALUES (v_t1_id, v_ev1_id, 'TMP-S101', 'Sample Team Alpha', '[COLLEGE_NAME]', '[TRACK_NAME_1]', true);

  INSERT INTO public.participants (team_id, event_id, full_name, email, phone, institution, department, year_of_study, role, is_sample)
  VALUES
    (v_t1_id, v_ev1_id, 'Sample Leader One', 'leader.alpha@example.invalid', '9000000001', '[COLLEGE_NAME]', 'Department Placeholder', 'Year 3', 'leader', true),
    (v_t1_id, v_ev1_id, 'Sample Member Two', 'member.alpha@example.invalid', '9000000002', '[COLLEGE_NAME]', 'Department Placeholder', 'Year 3', 'member', true);

  INSERT INTO public.registrations (id, registration_code, event_id, team_id, status, amount_due, payment_required, notes, is_sample)
  VALUES (v_r1_id, 'EVT-SMP101', v_ev1_id, v_t1_id, 'payment_submitted', 500.00, true, 'Sample seed registration awaiting manual verification.', true);

  INSERT INTO public.payment_submissions (
    registration_id, payment_config_id, method, transaction_ref, amount_claimed,
    payer_name, paid_at_label, screenshot_path, screenshot_mime, screenshot_size,
    screenshot_sha256, ocr_status, ocr_raw_text, ocr_extracted_ref,
    ocr_extracted_amount, ocr_extracted_upi, ocr_extracted_date,
    ocr_confidence, ocr_match_score, ocr_flags, verification_status, admin_notes, is_sample
  ) VALUES (
    v_r1_id, v_cfg_id, 'upi', '421098765432', 500.00,
    'Sample Participant 01', 'SAMPLE_DATE', 'sample-sample-receipt-valid.png', 'image/png', 0,
    '', 'completed', 'SAMPLE TEST RECEIPT\nPAYMENT SUCCESSFUL\nAMOUNT: INR 500.00\nUTR: 421098765432',
    '421098765432', 500.00, 'demo.eventhub@dummybank', 'SAMPLE_DATE',
    92.00, 90.00,
    '[{"code":"CLAIMED_AMOUNT_OK","severity":"ok","message":"Sample match flag."},{"code":"EXACT_REF_MATCH","severity":"ok","message":"Sample UTR match flag."}]'::jsonb,
    'pending', 'Seeded sample valid receipt for development only.', true
  );

  -- Sample Team 2 (flagged amount mismatch)
  INSERT INTO public.teams (id, event_id, team_code, name, institution, track, is_sample)
  VALUES (v_t2_id, v_ev1_id, 'TMP-S102', 'Sample Team Beta', '[COLLEGE_NAME]', '[TRACK_NAME_2]', true);

  INSERT INTO public.participants (team_id, event_id, full_name, email, phone, institution, department, year_of_study, role, is_sample)
  VALUES
    (v_t2_id, v_ev1_id, 'Sample Leader Two', 'leader.beta@example.invalid', '9000000003', '[COLLEGE_NAME]', 'Department Placeholder', 'Year 2', 'leader', true),
    (v_t2_id, v_ev1_id, 'Sample Member Three', 'member.beta@example.invalid', '9000000004', '[COLLEGE_NAME]', 'Department Placeholder', 'Year 2', 'member', true);

  INSERT INTO public.registrations (id, registration_code, event_id, team_id, status, amount_due, payment_required, notes, is_sample)
  VALUES (v_r2_id, 'EVT-SMP102', v_ev1_id, v_t2_id, 'payment_submitted', 500.00, true, 'Sample seed registration flagged for amount mismatch.', true);

  INSERT INTO public.payment_submissions (
    registration_id, payment_config_id, method, transaction_ref, amount_claimed,
    payer_name, paid_at_label, screenshot_path, screenshot_mime, screenshot_size,
    screenshot_sha256, ocr_status, ocr_raw_text, ocr_extracted_ref,
    ocr_extracted_amount, ocr_extracted_upi, ocr_extracted_date,
    ocr_confidence, ocr_match_score, ocr_flags, verification_status, admin_notes, is_sample
  ) VALUES (
    v_r2_id, v_cfg_id, 'upi', '421098760099', 250.00,
    'Sample Participant 02', 'SAMPLE_DATE', 'sample-sample-receipt-mismatch.png', 'image/png', 0,
    '', 'completed', 'SAMPLE TEST RECEIPT\nPAYMENT SUCCESSFUL\nAMOUNT: INR 250.00\nUTR: 421098760099',
    '421098760099', 250.00, 'demo.eventhub@dummybank', 'SAMPLE_DATE',
    90.00, 40.00,
    '[{"code":"CLAIMED_AMOUNT_MISMATCH","severity":"error","message":"Claimed amount (250) does not match expected fee (500)."}]'::jsonb,
    'flagged', 'Seeded sample mismatch receipt for queue testing.', true
  );

  -- Sample Team 3 (free workshop — verified)
  INSERT INTO public.teams (id, event_id, team_code, name, institution, track, is_sample)
  VALUES (v_t3_id, v_ev2_id, 'TMP-S103', 'Sample Solo Dev', '[COLLEGE_NAME]', '', true);

  INSERT INTO public.participants (team_id, event_id, full_name, email, phone, institution, department, year_of_study, role, is_sample)
  VALUES (v_t3_id, v_ev2_id, 'Sample Participant Free', 'solo.free@example.invalid', '9000000005', '[COLLEGE_NAME]', 'Department Placeholder', 'Year 1', 'leader', true);

  INSERT INTO public.registrations (id, registration_code, event_id, team_id, status, amount_due, payment_required, notes, is_sample)
  VALUES (v_r3_id, 'EVT-SMP103', v_ev2_id, v_t3_id, 'verified', 0.00, false, 'Sample zero-fee registration.', true);
END;
$$;
