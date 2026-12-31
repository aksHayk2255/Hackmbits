-- ============================================================================
-- IEDC EventHub — Migration 0007: HACKMBITS 2027 Participant Accounts &
-- Per-Participant Fee Architecture
--
-- Additive & idempotent:
--   1. Creates public.participant_accounts (Team Leader authentication, separate
--      from admin_profiles / Supabase Admin Auth).
--   2. Creates public.participant_sessions (SHA-256 hashed opaque session tokens).
--   3. Links public.teams.leader_account_id -> participant_accounts(id).
--   4. Adds public.events.fee_per_participant (default 200 INR/participant).
--   5. Adds public.participants.course (B.Tech / MCA / BCA).
--   6. Enables strict RLS (server-only via service_role; zero anon access).
--
-- Does NOT modify existing registrations, payments, RLS policies, or RPCs.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.participant_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  email text NOT NULL,
  phone text NOT NULL DEFAULT '',
  college text NOT NULL DEFAULT '',
  password_hash text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_participant_accounts_lower_email
  ON public.participant_accounts (lower(btrim(email)));

DROP TRIGGER IF EXISTS trg_participant_accounts_updated_at ON public.participant_accounts;
CREATE TRIGGER trg_participant_accounts_updated_at
  BEFORE UPDATE ON public.participant_accounts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.participant_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE,
  participant_id uuid NOT NULL REFERENCES public.participant_accounts(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  ip_address text NOT NULL DEFAULT '',
  user_agent text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_participant_sessions_participant
  ON public.participant_sessions (participant_id);

ALTER TABLE public.teams
  ADD COLUMN IF NOT EXISTS leader_account_id uuid REFERENCES public.participant_accounts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_teams_leader_account
  ON public.teams (leader_account_id)
  WHERE leader_account_id IS NOT NULL;

ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS fee_per_participant numeric(12, 2) NOT NULL DEFAULT 200;

ALTER TABLE public.participants
  ADD COLUMN IF NOT EXISTS course text NOT NULL DEFAULT '';

-- Strict RLS: participant_accounts & participant_sessions are strictly server-only
ALTER TABLE public.participant_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.participant_sessions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.participant_accounts FROM anon, authenticated;
REVOKE ALL ON public.participant_sessions FROM anon, authenticated;

DROP POLICY IF EXISTS participant_accounts_deny_clients ON public.participant_accounts;
CREATE POLICY participant_accounts_deny_clients
  ON public.participant_accounts
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS participant_sessions_deny_clients ON public.participant_sessions;
CREATE POLICY participant_sessions_deny_clients
  ON public.participant_sessions
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);
