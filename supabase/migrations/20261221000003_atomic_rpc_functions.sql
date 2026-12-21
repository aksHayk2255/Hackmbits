-- ============================================================================
-- IEDC EventHub — Migration 0003: Atomic PL/pgSQL RPC Functions
-- Phase B (Supabase PostgreSQL Implementation)
--
-- Security & Concurrency Notes:
--   - All functions explicitly pin `SET search_path = public, pg_temp`.
--   - All functions use `SELECT ... FOR UPDATE` row locks to serialize
--     concurrent mutations against the same event / payment / registration.
--   - PUBLIC/anon EXECUTE privileges are revoked; only service_role is
--     granted execution here. Phase C (RLS & Auth) will review fine-grained
--     authenticated-admin grants once Supabase Auth is active.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. register_team_atomic
--    Atomically validates availability, team size, unique member emails,
--    cross-team duplicate registrations, and capacity, then inserts
--    teams + participants + registrations in a single transaction.
--    Any RAISE EXCEPTION rolls back the entire transaction automatically.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.register_team_atomic(
  p_event_id uuid,
  p_team_code text,
  p_team_name text,
  p_institution text,
  p_track text,
  p_registration_code text,
  p_members jsonb,
  p_is_sample boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_event public.events%ROWTYPE;
  v_global_enabled text;
  v_member_count integer;
  v_distinct_email_count integer;
  v_active_team_count integer;
  v_conflicting_email text;
  v_team_id uuid;
  v_registration_id uuid;
  v_payment_required boolean;
  v_initial_status text;
  v_leader_email text;
  v_idx integer := 0;
  v_member jsonb;
BEGIN
  -- 1. Check global registration switch
  SELECT value INTO v_global_enabled
  FROM public.site_settings
  WHERE key = 'registration_enabled_globally';

  IF v_global_enabled = 'false' THEN
    RAISE EXCEPTION 'REGISTRATION_DISABLED_GLOBALLY: Public registrations are currently paused.'
      USING ERRCODE = 'P0001';
  END IF;

  -- 2. Lock the target event row to serialize concurrent registrations for capacity & email checks
  SELECT * INTO v_event
  FROM public.events
  WHERE id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'EVENT_NOT_FOUND: Event does not exist.'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_event.status <> 'published' OR NOT v_event.registration_open THEN
    RAISE EXCEPTION 'EVENT_NOT_OPEN: This event is not currently accepting registrations.'
      USING ERRCODE = 'P0001';
  END IF;

  -- 3. Validate members array and team size
  IF p_members IS NULL OR jsonb_typeof(p_members) <> 'array' THEN
    RAISE EXCEPTION 'INVALID_MEMBERS: Members must be a non-empty JSON array.'
      USING ERRCODE = '22023';
  END IF;

  v_member_count := jsonb_array_length(p_members);
  IF v_member_count < v_event.team_size_min OR v_member_count > v_event.team_size_max THEN
    RAISE EXCEPTION 'INVALID_TEAM_SIZE: Team size must be between % and % participant(s).',
      v_event.team_size_min, v_event.team_size_max
      USING ERRCODE = '22023';
  END IF;

  -- 4. Validate required member fields and uniqueness inside submitted team
  SELECT count(DISTINCT lower(btrim(COALESCE(elem->>'email', ''))))
  INTO v_distinct_email_count
  FROM jsonb_array_elements(p_members) AS elem
  WHERE btrim(COALESCE(elem->>'email', '')) <> '';

  IF v_distinct_email_count <> v_member_count THEN
    RAISE EXCEPTION 'DUPLICATE_MEMBER_EMAIL: Each team member must have a unique, non-empty email address.'
      USING ERRCODE = '23505';
  END IF;

  -- 5. Check for active duplicate registrations on the same event
  SELECT lower(btrim(p.email)) INTO v_conflicting_email
  FROM public.participants p
  JOIN public.registrations r ON r.team_id = p.team_id
  WHERE p.event_id = p_event_id
    AND r.status <> 'cancelled'
    AND lower(btrim(p.email)) IN (
      SELECT lower(btrim(elem->>'email'))
      FROM jsonb_array_elements(p_members) AS elem
    )
  LIMIT 1;

  IF v_conflicting_email IS NOT NULL THEN
    RAISE EXCEPTION 'DUPLICATE_REGISTRATION_EMAIL: Email "%" is already registered for this event.',
      v_conflicting_email
      USING ERRCODE = '23505';
  END IF;

  -- 6. Validate capacity under the event row lock
  SELECT count(*) INTO v_active_team_count
  FROM public.registrations
  WHERE event_id = p_event_id
    AND status <> 'cancelled';

  IF v_active_team_count >= v_event.max_teams THEN
    RAISE EXCEPTION 'CAPACITY_FULL: Maximum team capacity has been reached for this event.'
      USING ERRCODE = 'P0001';
  END IF;

  -- 7. Compute payment requirement & initial status
  v_payment_required := (v_event.registration_fee > 0);
  v_initial_status := CASE WHEN v_payment_required THEN 'pending_payment' ELSE 'verified' END;
  v_leader_email := lower(btrim(p_members->0->>'email'));

  -- 8. Create team record
  INSERT INTO public.teams (
    event_id, team_code, name, institution, track, is_sample
  ) VALUES (
    p_event_id,
    upper(btrim(p_team_code)),
    btrim(p_team_name),
    btrim(COALESCE(p_institution, '')),
    btrim(COALESCE(p_track, '')),
    COALESCE(p_is_sample, false)
  )
  RETURNING id INTO v_team_id;

  -- 9. Create participant records (index 0 = leader, rest = member)
  FOR v_member IN SELECT value FROM jsonb_array_elements(p_members)
  LOOP
    INSERT INTO public.participants (
      team_id, event_id, full_name, email, phone,
      institution, department, year_of_study, role, is_sample
    ) VALUES (
      v_team_id,
      p_event_id,
      btrim(COALESCE(v_member->>'full_name', '')),
      lower(btrim(COALESCE(v_member->>'email', ''))),
      btrim(COALESCE(v_member->>'phone', '')),
      btrim(COALESCE(NULLIF(v_member->>'institution', ''), p_institution, '')),
      btrim(COALESCE(v_member->>'department', '')),
      btrim(COALESCE(v_member->>'year_of_study', '')),
      CASE WHEN v_idx = 0 THEN 'leader' ELSE 'member' END,
      COALESCE(p_is_sample, false)
    );
    v_idx := v_idx + 1;
  END LOOP;

  -- 10. Create registration record
  INSERT INTO public.registrations (
    registration_code, event_id, team_id, status,
    amount_due, payment_required, notes, is_sample
  ) VALUES (
    upper(btrim(p_registration_code)),
    p_event_id,
    v_team_id,
    v_initial_status,
    v_event.registration_fee,
    v_payment_required,
    '',
    COALESCE(p_is_sample, false)
  )
  RETURNING id INTO v_registration_id;

  -- 11. Return structured DTO matching DataLayer RegisterTeamAtomicResult
  RETURN jsonb_build_object(
    'team_id', v_team_id,
    'registration_id', v_registration_id,
    'registration_code', upper(btrim(p_registration_code)),
    'team_code', upper(btrim(p_team_code)),
    'status', v_initial_status,
    'payment_required', v_payment_required,
    'amount_due', v_event.registration_fee,
    'leader_email', v_leader_email
  );
END;
$$;

REVOKE ALL ON FUNCTION public.register_team_atomic(uuid, text, text, text, text, text, jsonb, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.register_team_atomic(uuid, text, text, text, text, text, jsonb, boolean) TO service_role;

-- ----------------------------------------------------------------------------
-- 2. review_payment_atomic
--    Atomically locks the payment submission and linked registration, checks
--    state transitions and reviewer permissions, updates both records, and
--    writes an audit_logs entry inside the same transaction.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.review_payment_atomic(
  p_submission_id uuid,
  p_verification_status text,
  p_admin_notes text,
  p_reviewed_by uuid,
  p_ip_address text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_sub public.payment_submissions%ROWTYPE;
  v_reg public.registrations%ROWTYPE;
  v_admin public.admin_profiles%ROWTYPE;
  v_notes text := btrim(COALESCE(p_admin_notes, ''));
BEGIN
  -- 1. Validate requested status
  IF p_verification_status NOT IN ('pending', 'approved', 'rejected', 'flagged') THEN
    RAISE EXCEPTION 'INVALID_VERIFICATION_STATUS: Status "%" is not valid.', p_verification_status
      USING ERRCODE = '22023';
  END IF;

  IF p_verification_status = 'rejected' AND v_notes = '' THEN
    RAISE EXCEPTION 'REJECTION_REASON_REQUIRED: Admin notes must explain why the payment was rejected.'
      USING ERRCODE = '22023';
  END IF;

  -- 2. Verify reviewer exists, is active, and holds an authorized role
  SELECT * INTO v_admin
  FROM public.admin_profiles
  WHERE id = p_reviewed_by AND active = true;

  IF NOT FOUND OR v_admin.role NOT IN ('super_admin', 'verifier') THEN
    RAISE EXCEPTION 'FORBIDDEN_REVIEWER: Reviewer is inactive or lacks payment verification role.'
      USING ERRCODE = '42501';
  END IF;

  -- 3. Lock payment submission row first (consistent lock ordering prevents deadlocks)
  SELECT * INTO v_sub
  FROM public.payment_submissions
  WHERE id = p_submission_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PAYMENT_SUBMISSION_NOT_FOUND: Payment submission does not exist.'
      USING ERRCODE = 'P0002';
  END IF;

  -- 4. Lock linked registration row
  SELECT * INTO v_reg
  FROM public.registrations
  WHERE id = v_sub.registration_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'REGISTRATION_NOT_FOUND: Linked registration does not exist.'
      USING ERRCODE = 'P0002';
  END IF;

  -- 5. Guard invalid concurrent/duplicate state transitions
  IF v_reg.status = 'cancelled' THEN
    RAISE EXCEPTION 'REGISTRATION_CANCELLED: Cannot review payment for a cancelled registration.'
      USING ERRCODE = 'P0001';
  END IF;

  IF v_sub.verification_status = 'approved' AND p_verification_status = 'approved' THEN
    RAISE EXCEPTION 'ALREADY_APPROVED: Payment submission is already approved.'
      USING ERRCODE = 'P0001';
  END IF;

  IF p_verification_status = 'approved' AND v_reg.status = 'verified' THEN
    RAISE EXCEPTION 'REGISTRATION_ALREADY_VERIFIED: Registration already has a verified payment.'
      USING ERRCODE = 'P0001';
  END IF;

  -- 6. Friendly pre-check for duplicate approved UTR/screenshot (partial unique indexes enforce this too)
  IF p_verification_status = 'approved' AND NOT v_sub.is_sample THEN
    IF EXISTS (
      SELECT 1 FROM public.payment_submissions
      WHERE verification_status = 'approved'
        AND is_sample = false
        AND id <> v_sub.id
        AND upper(btrim(transaction_ref)) = upper(btrim(v_sub.transaction_ref))
    ) THEN
      RAISE EXCEPTION 'DUPLICATE_APPROVED_UTR: Transaction reference "%" is already approved on another registration.',
        v_sub.transaction_ref
        USING ERRCODE = '23505';
    END IF;

    IF btrim(v_sub.screenshot_sha256) <> '' AND EXISTS (
      SELECT 1 FROM public.payment_submissions
      WHERE verification_status = 'approved'
        AND is_sample = false
        AND id <> v_sub.id
        AND screenshot_sha256 = v_sub.screenshot_sha256
    ) THEN
      RAISE EXCEPTION 'DUPLICATE_APPROVED_SCREENSHOT: Screenshot hash is already approved on another registration.'
        USING ERRCODE = '23505';
    END IF;
  END IF;

  -- 7. Update payment submission
  UPDATE public.payment_submissions
  SET
    verification_status = p_verification_status,
    admin_notes = v_notes,
    reviewed_by = p_reviewed_by,
    reviewed_at = now()
  WHERE id = p_submission_id;

  -- 8. Synchronize registration status
  IF p_verification_status = 'approved' THEN
    UPDATE public.registrations
    SET
      status = 'verified',
      reviewed_by = p_reviewed_by,
      reviewed_at = now()
    WHERE id = v_sub.registration_id;
  ELSIF p_verification_status = 'rejected' THEN
    UPDATE public.registrations
    SET
      status = 'rejected',
      notes = v_notes,
      reviewed_by = p_reviewed_by,
      reviewed_at = now()
    WHERE id = v_sub.registration_id;
  END IF;

  -- 9. Record audit log atomically
  INSERT INTO public.audit_logs (
    admin_profile_id, action, entity_type, entity_id, details, ip_address
  ) VALUES (
    p_reviewed_by,
    'payment.' || p_verification_status,
    'payment_submission',
    p_submission_id::text,
    jsonb_build_object(
      'registration_id', v_sub.registration_id,
      'registration_code', v_reg.registration_code,
      'previous_status', v_sub.verification_status,
      'new_status', p_verification_status,
      'transaction_ref', v_sub.transaction_ref,
      'admin_notes', v_notes
    ),
    COALESCE(p_ip_address, '')
  );

  RETURN jsonb_build_object(
    'submission_id', p_submission_id,
    'registration_id', v_sub.registration_id,
    'previous_status', v_sub.verification_status,
    'verification_status', p_verification_status,
    'registration_status', CASE
      WHEN p_verification_status = 'approved' THEN 'verified'
      WHEN p_verification_status = 'rejected' THEN 'rejected'
      ELSE v_reg.status
    END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.review_payment_atomic(uuid, text, text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.review_payment_atomic(uuid, text, text, uuid, text) TO service_role;

-- ----------------------------------------------------------------------------
-- 3. check_rate_limit_atomic
--    Race-free fixed-window counter backed by public.rate_limits.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_rate_limit_atomic(
  p_key text,
  p_max_requests integer,
  p_window_seconds integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_now timestamptz := now();
  v_row public.rate_limits%ROWTYPE;
  v_allowed boolean;
  v_retry_after integer := 0;
BEGIN
  INSERT INTO public.rate_limits (key, count, window_start)
  VALUES (p_key, 1, v_now)
  ON CONFLICT (key) DO UPDATE
  SET
    count = CASE
      WHEN public.rate_limits.window_start <= (v_now - make_interval(secs => p_window_seconds))
        THEN 1
      ELSE public.rate_limits.count + 1
    END,
    window_start = CASE
      WHEN public.rate_limits.window_start <= (v_now - make_interval(secs => p_window_seconds))
        THEN v_now
      ELSE public.rate_limits.window_start
    END
  RETURNING * INTO v_row;

  v_allowed := (v_row.count <= p_max_requests);
  IF NOT v_allowed THEN
    v_retry_after := GREATEST(
      1,
      ceil(extract(epoch FROM ((v_row.window_start + make_interval(secs => p_window_seconds)) - v_now)))::integer
    );
  END IF;

  RETURN jsonb_build_object(
    'allowed', v_allowed,
    'remaining', GREATEST(0, p_max_requests - v_row.count),
    'retry_after_seconds', v_retry_after
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_rate_limit_atomic(text, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_rate_limit_atomic(text, integer, integer) TO service_role;
