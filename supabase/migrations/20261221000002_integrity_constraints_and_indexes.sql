-- ============================================================================
-- IEDC EventHub — Migration 0002: Integrity Constraints, Partial Unique Indexes
-- & Performance Indexes
-- Phase B (Supabase PostgreSQL Implementation)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Case-insensitive unique indexes
-- ----------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS uq_admin_profiles_lower_email
  ON public.admin_profiles (lower(btrim(email)));

-- Each participant email may appear only once inside the same team
CREATE UNIQUE INDEX IF NOT EXISTS uq_participants_team_lower_email
  ON public.participants (team_id, lower(btrim(email)));

-- At most one team leader per team
CREATE UNIQUE INDEX IF NOT EXISTS uq_participants_team_single_leader
  ON public.participants (team_id)
  WHERE role = 'leader';

-- ----------------------------------------------------------------------------
-- Partial unique indexes for payment integrity
--
-- IMPORTANT:
--   - Legitimate resubmissions after a rejected/pending/flagged payment are
--     FULLY PERMITTED because these unique indexes apply ONLY to approved
--     production (is_sample = false) submissions.
--   - Once a UTR or screenshot SHA-256 is approved for a live registration,
--     PostgreSQL guarantees no second live registration can approve the same
--     reference or image even under concurrent requests.
-- ----------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_submissions_approved_ref
  ON public.payment_submissions (upper(btrim(transaction_ref)))
  WHERE verification_status = 'approved' AND is_sample = false;

CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_submissions_approved_sha256
  ON public.payment_submissions (screenshot_sha256)
  WHERE verification_status = 'approved'
    AND btrim(screenshot_sha256) <> ''
    AND is_sample = false;

-- At most one active global payment config and one active config per event
CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_configs_active_global
  ON public.payment_configs ((event_id IS NULL))
  WHERE event_id IS NULL AND active = true;

CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_configs_active_event
  ON public.payment_configs (event_id)
  WHERE event_id IS NOT NULL AND active = true;

-- ----------------------------------------------------------------------------
-- Performance indexes matching DataLayer query patterns
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_events_status_featured
  ON public.events (status, is_featured DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_announcements_published_pinned
  ON public.announcements (published, pinned DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_announcements_event
  ON public.announcements (event_id)
  WHERE event_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_teams_event
  ON public.teams (event_id);

CREATE INDEX IF NOT EXISTS idx_participants_event_lower_email
  ON public.participants (event_id, lower(btrim(email)));

CREATE INDEX IF NOT EXISTS idx_participants_team
  ON public.participants (team_id);

CREATE INDEX IF NOT EXISTS idx_registrations_event_status
  ON public.registrations (event_id, status);

CREATE INDEX IF NOT EXISTS idx_registrations_active_event
  ON public.registrations (event_id)
  WHERE status <> 'cancelled';

CREATE INDEX IF NOT EXISTS idx_registrations_created_desc
  ON public.registrations (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payment_submissions_registration
  ON public.payment_submissions (registration_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payment_submissions_upper_ref
  ON public.payment_submissions (upper(btrim(transaction_ref)));

CREATE INDEX IF NOT EXISTS idx_payment_submissions_sha256
  ON public.payment_submissions (screenshot_sha256)
  WHERE screenshot_sha256 <> '';

CREATE INDEX IF NOT EXISTS idx_payment_submissions_queue
  ON public.payment_submissions (verification_status, created_at ASC)
  WHERE verification_status IN ('pending', 'flagged');

CREATE INDEX IF NOT EXISTS idx_admin_sessions_user
  ON public.admin_sessions (admin_profile_id);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires
  ON public.admin_sessions (expires_at);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_desc
  ON public.audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity
  ON public.audit_logs (entity_type, entity_id);

CREATE INDEX IF NOT EXISTS idx_rate_limits_window_start
  ON public.rate_limits (window_start);

-- ----------------------------------------------------------------------------
-- Duplicate participant prevention across active (non-cancelled) registrations
-- Runs as a safety net for direct SQL inserts as well as inside RPC calls.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_unique_active_participant_email()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_conflict_exists boolean;
BEGIN
  -- Serialize checks per event to prevent TOCTOU race conditions
  PERFORM 1 FROM public.events WHERE id = NEW.event_id FOR UPDATE;

  SELECT EXISTS (
    SELECT 1
    FROM public.participants p
    LEFT JOIN public.registrations r ON r.team_id = p.team_id
    WHERE p.event_id = NEW.event_id
      AND lower(btrim(p.email)) = lower(btrim(NEW.email))
      AND p.id IS DISTINCT FROM NEW.id
      AND p.team_id <> NEW.team_id
      AND COALESCE(r.status, 'pending_payment') <> 'cancelled'
  ) INTO v_conflict_exists;

  IF v_conflict_exists THEN
    RAISE EXCEPTION 'DUPLICATE_REGISTRATION_EMAIL: Email "%" is already registered for this event.', lower(btrim(NEW.email))
      USING ERRCODE = '23505';
  END IF;

  NEW.email := lower(btrim(NEW.email));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_participants_unique_active_email ON public.participants;
CREATE TRIGGER trg_participants_unique_active_email
  BEFORE INSERT OR UPDATE OF email, event_id, team_id ON public.participants
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_unique_active_participant_email();
