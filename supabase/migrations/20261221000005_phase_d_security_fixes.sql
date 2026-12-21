-- ============================================================================
-- IEDC EventHub — Migration 0005: Phase D Security Corrections
--
-- Addresses the two Phase C security audit items WITHOUT modifying historical
-- migrations 000001–000004:
--
--   1. Public payment configuration exposure:
--      Removes direct anonymous SELECT access to public.payment_configs so
--      bank account numbers, IFSC codes, and internal configuration metadata
--      are never exposed via PostgREST. Public payment instructions are served
--      exclusively through the rate-limited server endpoint
--      GET /api/public/registrations/[code]/payment-info.
--
--   2. Verifier direct UPDATE access:
--      Removes direct UPDATE policies for verifiers on public.payment_submissions
--      and public.registrations. All payment approvals, rejections, and flags
--      must flow through public.review_payment_atomic(...) invoked by the
--      trusted server-side service_role with authenticated reviewer identity
--      resolved from public.admin_profiles.
--
-- Idempotent: safe to re-run.
-- ============================================================================

-- 1. Close direct anon reads on public.payment_configs
DROP POLICY IF EXISTS payment_configs_public_select ON public.payment_configs;
REVOKE SELECT ON public.payment_configs FROM anon;

-- Ensure active admins can still read payment_configs (existing policy retained)
DROP POLICY IF EXISTS payment_configs_admin_select ON public.payment_configs;
CREATE POLICY payment_configs_admin_select
  ON public.payment_configs
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- 2. Close direct verifier UPDATE policies on payment_submissions & registrations
DROP POLICY IF EXISTS payment_submissions_reviewer_update ON public.payment_submissions;
DROP POLICY IF EXISTS registrations_verifier_update ON public.registrations;

-- Only super_admin retains direct administrative UPDATE override on payment_submissions
DROP POLICY IF EXISTS payment_submissions_super_admin_update ON public.payment_submissions;
CREATE POLICY payment_submissions_super_admin_update
  ON public.payment_submissions
  FOR UPDATE
  TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin']))
  WITH CHECK (public.has_admin_role(ARRAY['super_admin']));

-- Re-affirm all payment verification RPCs stay restricted to service_role only
REVOKE ALL ON FUNCTION public.review_payment_atomic(uuid, text, text, uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.review_payment_atomic(uuid, text, text, uuid, text)
  TO service_role;

REVOKE ALL ON FUNCTION public.register_team_atomic(uuid, text, text, text, text, text, jsonb, boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_team_atomic(uuid, text, text, text, text, text, jsonb, boolean)
  TO service_role;

REVOKE ALL ON FUNCTION public.check_rate_limit_atomic(text, integer, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit_atomic(text, integer, integer)
  TO service_role;

-- 3. Helpful index for auth_user_id lookups during Auth middleware/session resolution
CREATE INDEX IF NOT EXISTS idx_admin_profiles_auth_user_active
  ON public.admin_profiles (auth_user_id)
  WHERE active = true AND auth_user_id IS NOT NULL;
