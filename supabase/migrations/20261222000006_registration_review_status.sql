-- ============================================================================
-- IEDC EventHub — Migration 0006: Independent Registration Review Status
--
-- Purpose:
--   Separates organizer REGISTRATION approval decisions (pending / approved /
--   declined) from the existing PAYMENT verification workflow
--   (registrations.status + payment_submissions.verification_status).
--
-- Safety Guarantees:
--   - Does NOT modify registrations.status or any payment column.
--   - Does NOT modify payment_submissions, review_payment_atomic, or
--     register_team_atomic.
--   - Does NOT alter existing RLS policies or grants.
--   - Additive & idempotent: safe to run on existing databases.
-- ============================================================================

ALTER TABLE public.registrations
  ADD COLUMN IF NOT EXISTS review_status text NOT NULL DEFAULT 'pending';

ALTER TABLE public.registrations
  ADD COLUMN IF NOT EXISTS review_reason text NOT NULL DEFAULT '';

ALTER TABLE public.registrations
  ADD COLUMN IF NOT EXISTS review_decided_by uuid REFERENCES public.admin_profiles(id) ON DELETE SET NULL;

ALTER TABLE public.registrations
  ADD COLUMN IF NOT EXISTS review_decided_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_registrations_review_status'
      AND conrelid = 'public.registrations'::regclass
  ) THEN
    ALTER TABLE public.registrations
      ADD CONSTRAINT chk_registrations_review_status
      CHECK (review_status IN ('pending', 'approved', 'declined'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_registrations_review_status
  ON public.registrations (review_status, created_at DESC);
