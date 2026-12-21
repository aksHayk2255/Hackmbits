-- ============================================================================
-- IEDC EventHub — Migration 0004: Row Level Security (RLS) & Private Storage
-- Phase C (Supabase Security Hardening)
--
-- Security Model:
--   - Least-privilege RLS enabled on all 12 public.* tables.
--   - Non-recursive SECURITY DEFINER admin helpers pinned to
--     `search_path = public, pg_temp`, backed strictly by
--     public.admin_profiles.auth_user_id -> auth.users(id).
--   - Never trusts JWT user_metadata or client-supplied role claims.
--   - Public (anon) reads limited strictly to published events, published
--     announcements, explicitly public site_settings, and active payment
--     configs tied to global defaults or published/closed events.
--   - All PII, admin, session, audit, and rate-limit tables are fully closed
--     to anon access.
--   - All atomic RPCs remain restricted to service_role only (PUBLIC, anon,
--     and authenticated EXECUTE explicitly revoked).
--   - Private storage bucket `payment-screenshots` (5 MiB limit, PNG/JPEG/WEBP
--     only, public = false) accessible solely to active super_admin / verifier
--     profiles (or server-side service_role).
--
-- Non-PII Storage Object Key Convention (for Phase D integration):
--   events/<event_uuid>/registrations/<registration_uuid>/<submission_uuid>.<png|jpg|webp>
--
-- Note on Idempotency:
--   All policies use DROP POLICY IF EXISTS before CREATE POLICY so this
--   migration can be safely re-run during development.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Admin Authorization Helpers (non-recursive, search_path-pinned)
-- ----------------------------------------------------------------------------

-- Returns TRUE iff the current Supabase Auth user has an active admin profile.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL THEN false
    ELSE EXISTS (
      SELECT 1
      FROM public.admin_profiles ap
      WHERE ap.auth_user_id = auth.uid()
        AND ap.active = true
    )
  END;
$$;

-- Returns TRUE iff the current Supabase Auth user has an active admin profile
-- whose role is contained in p_roles (supports: super_admin, organizer, verifier).
CREATE OR REPLACE FUNCTION public.has_admin_role(p_roles text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL OR p_roles IS NULL OR array_length(p_roles, 1) IS NULL THEN false
    ELSE EXISTS (
      SELECT 1
      FROM public.admin_profiles ap
      WHERE ap.auth_user_id = auth.uid()
        AND ap.active = true
        AND ap.role = ANY(p_roles)
    )
  END;
$$;

-- Restrict helper execution strictly to authenticated users and service_role.
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.has_admin_role(text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_admin_role(text[]) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 2. Defense-in-depth trigger preventing privilege self-escalation / self-lockout
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_admin_profile_self_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- Trusted backend service_role bypasses self-edit guard during provisioning/recovery.
  IF current_setting('request.jwt.claim.role', true) = 'service_role' OR auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  -- Prevent any non-super_admin from altering authorization columns.
  IF (
    NEW.role IS DISTINCT FROM OLD.role
    OR NEW.active IS DISTINCT FROM OLD.active
    OR NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id
    OR lower(btrim(NEW.email)) IS DISTINCT FROM lower(btrim(OLD.email))
  ) AND NOT public.has_admin_role(ARRAY['super_admin']) THEN
    RAISE EXCEPTION 'FORBIDDEN_AUTH_FIELD_CHANGE: Insufficient permissions to modify admin authorization fields.'
      USING ERRCODE = '42501';
  END IF;

  -- Prevent super_admin from accidentally demoting or deactivating their own active session account.
  IF OLD.auth_user_id IS NOT NULL AND OLD.auth_user_id = auth.uid() THEN
    IF NEW.active = false THEN
      RAISE EXCEPTION 'SELF_DEACTIVATION_BLOCKED: Administrators cannot deactivate their own account.'
        USING ERRCODE = 'P0001';
    END IF;
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'SELF_ROLE_CHANGE_BLOCKED: Administrators cannot change their own role.'
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_admin_profiles_guard_escalation ON public.admin_profiles;
CREATE TRIGGER trg_admin_profiles_guard_escalation
  BEFORE UPDATE ON public.admin_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_admin_profile_self_escalation();

-- Trigger functions should never be directly callable via RPC.
REVOKE ALL ON FUNCTION public.prevent_admin_profile_self_escalation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_unique_active_participant_email() FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. Enable Row Level Security on all 12 public tables
-- ----------------------------------------------------------------------------
ALTER TABLE public.site_settings       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_profiles      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_sessions      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.participants        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registrations       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_configs     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limits         ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 4. Defense-in-depth table privileges (tighten defaults before RLS checks)
-- ----------------------------------------------------------------------------
-- Anonymous visitors may never write to any table or read sensitive/PII tables.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE SELECT ON public.admin_profiles      FROM anon;
REVOKE SELECT ON public.admin_sessions      FROM anon;
REVOKE SELECT ON public.teams               FROM anon;
REVOKE SELECT ON public.participants        FROM anon;
REVOKE SELECT ON public.registrations       FROM anon;
REVOKE SELECT ON public.payment_submissions FROM anon;
REVOKE SELECT ON public.audit_logs          FROM anon;
REVOKE SELECT ON public.rate_limits         FROM anon;

-- Transitional session and rate-limit tables are strictly server-only.
REVOKE ALL ON public.admin_sessions FROM authenticated;
REVOKE ALL ON public.rate_limits    FROM authenticated;
-- Audit logs are immutable via client tokens (written only by service_role / SECURITY DEFINER RPCs).
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.audit_logs FROM authenticated;

-- Ensure anon retains SELECT on public-eligible tables (still filtered by RLS).
GRANT SELECT ON public.site_settings   TO anon, authenticated;
GRANT SELECT ON public.events          TO anon, authenticated;
GRANT SELECT ON public.announcements   TO anon, authenticated;
GRANT SELECT ON public.payment_configs TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 5. RLS Policies — public.site_settings
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS site_settings_public_select ON public.site_settings;
CREATE POLICY site_settings_public_select
  ON public.site_settings
  FOR SELECT
  TO anon, authenticated
  USING (
    category IN ('identity', 'event', 'contact', 'appearance')
    OR key IN (
      'template_mode',
      'global_banner_text',
      'registration_enabled_globally',
      'payment_verification_note'
    )
  );

DROP POLICY IF EXISTS site_settings_admin_select ON public.site_settings;
CREATE POLICY site_settings_admin_select
  ON public.site_settings
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS site_settings_super_admin_insert ON public.site_settings;
CREATE POLICY site_settings_super_admin_insert
  ON public.site_settings
  FOR INSERT
  TO authenticated
  WITH CHECK (public.has_admin_role(ARRAY['super_admin']));

DROP POLICY IF EXISTS site_settings_super_admin_update ON public.site_settings;
CREATE POLICY site_settings_super_admin_update
  ON public.site_settings
  FOR UPDATE
  TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin']))
  WITH CHECK (public.has_admin_role(ARRAY['super_admin']));

DROP POLICY IF EXISTS site_settings_super_admin_delete ON public.site_settings;
CREATE POLICY site_settings_super_admin_delete
  ON public.site_settings
  FOR DELETE
  TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin']));

-- ----------------------------------------------------------------------------
-- 6. RLS Policies — public.events
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS events_public_select ON public.events;
CREATE POLICY events_public_select
  ON public.events
  FOR SELECT
  TO anon, authenticated
  USING (status IN ('published', 'closed'));

DROP POLICY IF EXISTS events_admin_select ON public.events;
CREATE POLICY events_admin_select
  ON public.events
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS events_organizer_insert ON public.events;
CREATE POLICY events_organizer_insert
  ON public.events
  FOR INSERT
  TO authenticated
  WITH CHECK (public.has_admin_role(ARRAY['super_admin', 'organizer']));

DROP POLICY IF EXISTS events_organizer_update ON public.events;
CREATE POLICY events_organizer_update
  ON public.events
  FOR UPDATE
  TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin', 'organizer']))
  WITH CHECK (public.has_admin_role(ARRAY['super_admin', 'organizer']));

DROP POLICY IF EXISTS events_organizer_delete ON public.events;
CREATE POLICY events_organizer_delete
  ON public.events
  FOR DELETE
  TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin', 'organizer']));

-- ----------------------------------------------------------------------------
-- 7. RLS Policies — public.announcements
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS announcements_public_select ON public.announcements;
CREATE POLICY announcements_public_select
  ON public.announcements
  FOR SELECT
  TO anon, authenticated
  USING (published = true);

DROP POLICY IF EXISTS announcements_admin_select ON public.announcements;
CREATE POLICY announcements_admin_select
  ON public.announcements
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS announcements_organizer_insert ON public.announcements;
CREATE POLICY announcements_organizer_insert
  ON public.announcements
  FOR INSERT
  TO authenticated
  WITH CHECK (public.has_admin_role(ARRAY['super_admin', 'organizer']));

DROP POLICY IF EXISTS announcements_organizer_update ON public.announcements;
CREATE POLICY announcements_organizer_update
  ON public.announcements
  FOR UPDATE
  TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin', 'organizer']))
  WITH CHECK (public.has_admin_role(ARRAY['super_admin', 'organizer']));

DROP POLICY IF EXISTS announcements_organizer_delete ON public.announcements;
CREATE POLICY announcements_organizer_delete
  ON public.announcements
  FOR DELETE
  TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin', 'organizer']));

-- ----------------------------------------------------------------------------
-- 8. RLS Policies — public.admin_profiles
--    - No anon access.
--    - Active admins may read ONLY their own profile (for session introspection).
--    - Only super_admin may list, insert, update, or delete admin accounts.
--    - No self-UPDATE policy (prevents self role/active escalation).
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS admin_profiles_self_select ON public.admin_profiles;
CREATE POLICY admin_profiles_self_select
  ON public.admin_profiles
  FOR SELECT
  TO authenticated
  USING (auth_user_id = auth.uid() AND active = true);

DROP POLICY IF EXISTS admin_profiles_super_admin_select ON public.admin_profiles;
CREATE POLICY admin_profiles_super_admin_select
  ON public.admin_profiles
  FOR SELECT
  TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin']));

DROP POLICY IF EXISTS admin_profiles_super_admin_insert ON public.admin_profiles;
CREATE POLICY admin_profiles_super_admin_insert
  ON public.admin_profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (public.has_admin_role(ARRAY['super_admin']));

DROP POLICY IF EXISTS admin_profiles_super_admin_update ON public.admin_profiles;
CREATE POLICY admin_profiles_super_admin_update
  ON public.admin_profiles
  FOR UPDATE
  TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin']))
  WITH CHECK (public.has_admin_role(ARRAY['super_admin']));

DROP POLICY IF EXISTS admin_profiles_super_admin_delete ON public.admin_profiles;
CREATE POLICY admin_profiles_super_admin_delete
  ON public.admin_profiles
  FOR DELETE
  TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin']));

-- ----------------------------------------------------------------------------
-- 9. RLS Policies — public.admin_sessions (TRANSITIONAL — server-only)
--    Explicitly no permissive policies for anon or authenticated.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS admin_sessions_deny_all_clients ON public.admin_sessions;
CREATE POLICY admin_sessions_deny_all_clients
  ON public.admin_sessions
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);

-- ----------------------------------------------------------------------------
-- 10. RLS Policies — public.teams
--     - No anon access.
--     - Active admins (super_admin, organizer, verifier) may read teams.
--     - super_admin & organizer may create/update; only super_admin deletes.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS teams_admin_select ON public.teams;
CREATE POLICY teams_admin_select
  ON public.teams
  FOR SELECT
  TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin', 'organizer', 'verifier']));

DROP POLICY IF EXISTS teams_organizer_insert ON public.teams;
CREATE POLICY teams_organizer_insert
  ON public.teams
  FOR INSERT
  TO authenticated
  WITH CHECK (public.has_admin_role(ARRAY['super_admin', 'organizer']));

DROP POLICY IF EXISTS teams_organizer_update ON public.teams;
CREATE POLICY teams_organizer_update
  ON public.teams
  FOR UPDATE
  TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin', 'organizer']))
  WITH CHECK (public.has_admin_role(ARRAY['super_admin', 'organizer']));

DROP POLICY IF EXISTS teams_super_admin_delete ON public.teams;
CREATE POLICY teams_super_admin_delete
  ON public.teams
  FOR DELETE
  TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin']));

-- ----------------------------------------------------------------------------
-- 11. RLS Policies — public.participants
--     - No anon access (PII strictly protected).
--     - super_admin & organizer may read/insert/update all participants.
--     - verifier may read ONLY team leader rows (role = 'leader') needed to
--       match payment submissions.
--     - Only super_admin may delete participants.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS participants_organizer_select ON public.participants;
CREATE POLICY participants_organizer_select
  ON public.participants
  FOR SELECT
  TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin', 'organizer']));

DROP POLICY IF EXISTS participants_verifier_leader_select ON public.participants;
CREATE POLICY participants_verifier_leader_select
  ON public.participants
  FOR SELECT
  TO authenticated
  USING (public.has_admin_role(ARRAY['verifier']) AND role = 'leader');

DROP POLICY IF EXISTS participants_organizer_insert ON public.participants;
CREATE POLICY participants_organizer_insert
  ON public.participants
  FOR INSERT
  TO authenticated
  WITH CHECK (public.has_admin_role(ARRAY['super_admin', 'organizer']));

DROP POLICY IF EXISTS participants_organizer_update ON public.participants;
CREATE POLICY participants_organizer_update
  ON public.participants
  FOR UPDATE
  TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin', 'organizer']))
  WITH CHECK (public.has_admin_role(ARRAY['super_admin', 'organizer']));

DROP POLICY IF EXISTS participants_super_admin_delete ON public.participants;
CREATE POLICY participants_super_admin_delete
  ON public.participants
  FOR DELETE
  TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin']));

-- ----------------------------------------------------------------------------
-- 12. RLS Policies — public.registrations
--     - No anon access (public registration & status lookup run through
--       trusted server routes using service_role + leader email check).
--     - All active admins may read registrations.
--     - super_admin & organizer may insert/update registrations.
--     - verifier may update only payment-verification-related statuses
--       (pending_payment, payment_submitted, verified, rejected) and may not
--       delete or arbitrarily cancel/waitlist registrations.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS registrations_admin_select ON public.registrations;
CREATE POLICY registrations_admin_select
  ON public.registrations
  FOR SELECT
  TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin', 'organizer', 'verifier']));

DROP POLICY IF EXISTS registrations_organizer_insert ON public.registrations;
CREATE POLICY registrations_organizer_insert
  ON public.registrations
  FOR INSERT
  TO authenticated
  WITH CHECK (public.has_admin_role(ARRAY['super_admin', 'organizer']));

DROP POLICY IF EXISTS registrations_organizer_update ON public.registrations;
CREATE POLICY registrations_organizer_update
  ON public.registrations
  FOR UPDATE
  TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin', 'organizer']))
  WITH CHECK (public.has_admin_role(ARRAY['super_admin', 'organizer']));

DROP POLICY IF EXISTS registrations_verifier_update ON public.registrations;
CREATE POLICY registrations_verifier_update
  ON public.registrations
  FOR UPDATE
  TO authenticated
  USING (
    public.has_admin_role(ARRAY['verifier'])
    AND status IN ('pending_payment', 'payment_submitted', 'verified', 'rejected')
  )
  WITH CHECK (
    public.has_admin_role(ARRAY['verifier'])
    AND status IN ('pending_payment', 'payment_submitted', 'verified', 'rejected')
  );

DROP POLICY IF EXISTS registrations_super_admin_delete ON public.registrations;
CREATE POLICY registrations_super_admin_delete
  ON public.registrations
  FOR DELETE
  TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin']));

-- ----------------------------------------------------------------------------
-- 13. RLS Policies — public.payment_configs
--     - Public may read ONLY active global instructions or active configs
--       belonging to published/closed events (draft event payment info stays hidden).
--     - Only super_admin may create, edit, or delete payment configurations.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS payment_configs_public_select ON public.payment_configs;
CREATE POLICY payment_configs_public_select
  ON public.payment_configs
  FOR SELECT
  TO anon, authenticated
  USING (
    active = true
    AND (
      event_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.events e
        WHERE e.id = payment_configs.event_id
          AND e.status IN ('published', 'closed')
      )
    )
  );

DROP POLICY IF EXISTS payment_configs_admin_select ON public.payment_configs;
CREATE POLICY payment_configs_admin_select
  ON public.payment_configs
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS payment_configs_super_admin_insert ON public.payment_configs;
CREATE POLICY payment_configs_super_admin_insert
  ON public.payment_configs
  FOR INSERT
  TO authenticated
  WITH CHECK (public.has_admin_role(ARRAY['super_admin']));

DROP POLICY IF EXISTS payment_configs_super_admin_update ON public.payment_configs;
CREATE POLICY payment_configs_super_admin_update
  ON public.payment_configs
  FOR UPDATE
  TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin']))
  WITH CHECK (public.has_admin_role(ARRAY['super_admin']));

DROP POLICY IF EXISTS payment_configs_super_admin_delete ON public.payment_configs;
CREATE POLICY payment_configs_super_admin_delete
  ON public.payment_configs
  FOR DELETE
  TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin']));

-- ----------------------------------------------------------------------------
-- 14. RLS Policies — public.payment_submissions
--     - No anon access (public uploads go through trusted server route using
--       service_role after magic-byte, size, and SHA-256 checks).
--     - Active admins may read submissions (matches /api/admin/payments).
--     - Only super_admin & verifier may update verification outcomes.
--     - Only super_admin may insert or delete submissions directly.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS payment_submissions_admin_select ON public.payment_submissions;
CREATE POLICY payment_submissions_admin_select
  ON public.payment_submissions
  FOR SELECT
  TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin', 'organizer', 'verifier']));

DROP POLICY IF EXISTS payment_submissions_super_admin_insert ON public.payment_submissions;
CREATE POLICY payment_submissions_super_admin_insert
  ON public.payment_submissions
  FOR INSERT
  TO authenticated
  WITH CHECK (public.has_admin_role(ARRAY['super_admin']));

DROP POLICY IF EXISTS payment_submissions_reviewer_update ON public.payment_submissions;
CREATE POLICY payment_submissions_reviewer_update
  ON public.payment_submissions
  FOR UPDATE
  TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin', 'verifier']))
  WITH CHECK (public.has_admin_role(ARRAY['super_admin', 'verifier']));

DROP POLICY IF EXISTS payment_submissions_super_admin_delete ON public.payment_submissions;
CREATE POLICY payment_submissions_super_admin_delete
  ON public.payment_submissions
  FOR DELETE
  TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin']));

-- ----------------------------------------------------------------------------
-- 15. RLS Policies — public.audit_logs (append-only, super_admin read)
--     - Writes occur strictly via service_role or SECURITY DEFINER RPCs.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS audit_logs_super_admin_select ON public.audit_logs;
CREATE POLICY audit_logs_super_admin_select
  ON public.audit_logs
  FOR SELECT
  TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin']));

-- ----------------------------------------------------------------------------
-- 16. RLS Policies — public.rate_limits (server-only)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS rate_limits_deny_all_clients ON public.rate_limits;
CREATE POLICY rate_limits_deny_all_clients
  ON public.rate_limits
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);

-- ----------------------------------------------------------------------------
-- 17. Re-affirm Atomic RPC Execution Restrictions
--     Explicitly revoke PUBLIC, anon, AND authenticated execution so clients
--     cannot bypass server-side rate limiting, validation, or CSRF checks.
--     Trusted server routes call these RPCs via service_role.
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.register_team_atomic(uuid, text, text, text, text, text, jsonb, boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_team_atomic(uuid, text, text, text, text, text, jsonb, boolean)
  TO service_role;

REVOKE ALL ON FUNCTION public.review_payment_atomic(uuid, text, text, uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.review_payment_atomic(uuid, text, text, uuid, text)
  TO service_role;

REVOKE ALL ON FUNCTION public.check_rate_limit_atomic(text, integer, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit_atomic(text, integer, integer)
  TO service_role;

-- ----------------------------------------------------------------------------
-- 18. Supabase Private Storage Bucket: `payment-screenshots`
--     - Private (public = false): NO permanent public URLs.
--     - 5 MiB (5242880 bytes) max file size (matches MAX_UPLOAD_BYTES default).
--     - Strict MIME allowlist: image/png, image/jpeg, image/webp.
--     - Object key convention:
--         events/<event_uuid>/registrations/<registration_uuid>/<submission_uuid>.<ext>
--     - Direct anonymous uploads & reads are denied. Uploads occur server-side
--       via service_role after binary magic-byte validation.
--     - Authorized verifiers & super_admins may retrieve screenshots via
--       authenticated requests, short-lived signed URLs, or server streaming.
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'payment-screenshots',
  'payment-screenshots',
  false,
  5242880,
  ARRAY['image/png', 'image/jpeg', 'image/webp']::text[]
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp']::text[];

DROP POLICY IF EXISTS payment_screenshots_admin_select ON storage.objects;
CREATE POLICY payment_screenshots_admin_select
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'payment-screenshots'
    AND public.has_admin_role(ARRAY['super_admin', 'verifier'])
  );

DROP POLICY IF EXISTS payment_screenshots_super_admin_insert ON storage.objects;
CREATE POLICY payment_screenshots_super_admin_insert
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'payment-screenshots'
    AND public.has_admin_role(ARRAY['super_admin'])
    AND (storage.foldername(name))[1] = 'events'
    AND lower(storage.extension(name)) IN ('png', 'jpg', 'jpeg', 'webp')
  );

DROP POLICY IF EXISTS payment_screenshots_super_admin_update ON storage.objects;
CREATE POLICY payment_screenshots_super_admin_update
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'payment-screenshots'
    AND public.has_admin_role(ARRAY['super_admin'])
  )
  WITH CHECK (
    bucket_id = 'payment-screenshots'
    AND public.has_admin_role(ARRAY['super_admin'])
    AND (storage.foldername(name))[1] = 'events'
    AND lower(storage.extension(name)) IN ('png', 'jpg', 'jpeg', 'webp')
  );

DROP POLICY IF EXISTS payment_screenshots_super_admin_delete ON storage.objects;
CREATE POLICY payment_screenshots_super_admin_delete
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'payment-screenshots'
    AND public.has_admin_role(ARRAY['super_admin'])
  );
