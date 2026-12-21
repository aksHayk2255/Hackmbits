-- ============================================================================
-- IEDC EventHub — Migration 0001: Initial PostgreSQL Schema
-- Phase B (Supabase PostgreSQL Implementation)
--
-- Design Principles:
--   - UUID primary keys (gen_random_uuid()) on entity tables
--   - timestamptz timestamps in UTC
--   - JSONB for structured nested event collections, OCR flags, and audit details
--   - Strict foreign keys (including composite (team_id, event_id) integrity)
--   - Template-first: inserts ONLY generic [PLACEHOLDER] settings and a dummy
--     payment configuration row. ZERO real college/event/UPI/bank/user data.
--   - Transitional tables: admin_sessions is retained strictly until Phase D
--     completes the cutover to Supabase Auth.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- Shared trigger: keep updated_at current on every UPDATE
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. site_settings (key-value dynamic configuration)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.site_settings (
  key text PRIMARY KEY,
  value text NOT NULL,
  category text NOT NULL DEFAULT 'identity',
  label text NOT NULL,
  description text NOT NULL DEFAULT '',
  input_type text NOT NULL DEFAULT 'text'
    CHECK (input_type IN ('text', 'textarea', 'email', 'url', 'color', 'boolean', 'number')),
  default_placeholder text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_site_settings_updated_at ON public.site_settings;
CREATE TRIGGER trg_site_settings_updated_at
  BEFORE UPDATE ON public.site_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. events
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  tagline text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'Hackathon',
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'closed', 'archived')),
  date_label text NOT NULL DEFAULT '[EVENT_DATE]',
  start_at timestamptz,
  end_at timestamptz,
  venue text NOT NULL DEFAULT '[EVENT_VENUE]',
  mode text NOT NULL DEFAULT 'Offline',
  team_size_min integer NOT NULL DEFAULT 1,
  team_size_max integer NOT NULL DEFAULT 4,
  team_size_label text NOT NULL DEFAULT '[TEAM_SIZE]',
  registration_fee numeric(12, 2) NOT NULL DEFAULT 0,
  registration_fee_label text NOT NULL DEFAULT '[REGISTRATION_FEE]',
  max_teams integer NOT NULL DEFAULT 100,
  registration_open boolean NOT NULL DEFAULT true,
  rules jsonb NOT NULL DEFAULT '[]'::jsonb,
  schedule jsonb NOT NULL DEFAULT '[]'::jsonb,
  prizes jsonb NOT NULL DEFAULT '[]'::jsonb,
  sponsors jsonb NOT NULL DEFAULT '[]'::jsonb,
  tracks jsonb NOT NULL DEFAULT '[]'::jsonb,
  faqs jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_featured boolean NOT NULL DEFAULT false,
  is_sample boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_events_slug_format CHECK (slug ~ '^[a-z0-9-]+$'),
  CONSTRAINT chk_events_team_size_range CHECK (team_size_min >= 1 AND team_size_max >= team_size_min AND team_size_max <= 20),
  CONSTRAINT chk_events_fee_non_negative CHECK (registration_fee >= 0),
  CONSTRAINT chk_events_max_teams_positive CHECK (max_teams >= 1),
  CONSTRAINT chk_events_date_window CHECK (end_at IS NULL OR start_at IS NULL OR end_at >= start_at),
  CONSTRAINT chk_events_json_arrays CHECK (
    jsonb_typeof(rules) = 'array'
    AND jsonb_typeof(schedule) = 'array'
    AND jsonb_typeof(prizes) = 'array'
    AND jsonb_typeof(sponsors) = 'array'
    AND jsonb_typeof(tracks) = 'array'
    AND jsonb_typeof(faqs) = 'array'
  )
);

DROP TRIGGER IF EXISTS trg_events_updated_at ON public.events;
CREATE TRIGGER trg_events_updated_at
  BEFORE UPDATE ON public.events
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. announcements
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid REFERENCES public.events(id) ON DELETE SET NULL,
  title text NOT NULL,
  body text NOT NULL,
  priority text NOT NULL DEFAULT 'info'
    CHECK (priority IN ('info', 'important', 'urgent')),
  published boolean NOT NULL DEFAULT true,
  pinned boolean NOT NULL DEFAULT false,
  is_sample boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_announcements_updated_at ON public.announcements;
CREATE TRIGGER trg_announcements_updated_at
  BEFORE UPDATE ON public.announcements
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. admin_profiles (compatible with both custom auth transition & Supabase Auth)
--    - During Phase B/C transition: password_hash may be populated for legacy import
--    - In Phase D (Supabase Auth): auth_user_id links directly to auth.users(id)
--      and password_hash will be cleared/dropped after cutover.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  email text NOT NULL,
  full_name text NOT NULL,
  role text NOT NULL DEFAULT 'organizer'
    CHECK (role IN ('super_admin', 'organizer', 'verifier')),
  password_hash text,
  active boolean NOT NULL DEFAULT true,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_admin_profiles_updated_at ON public.admin_profiles;
CREATE TRIGGER trg_admin_profiles_updated_at
  BEFORE UPDATE ON public.admin_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. admin_sessions (TRANSITIONAL — retained strictly until Phase D auth cutover)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE,
  admin_profile_id uuid NOT NULL REFERENCES public.admin_profiles(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  ip_address text NOT NULL DEFAULT '',
  user_agent text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.admin_sessions IS
  'TRANSITIONAL: Retained during migration from custom scrypt session auth to Supabase Auth. Drop after Phase D cutover is verified.';

-- ----------------------------------------------------------------------------
-- 6. teams
--    Composite UNIQUE (id, event_id) enables strict FK integrity from
--    participants and registrations so records cannot drift across events.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  team_code text NOT NULL UNIQUE,
  name text NOT NULL,
  institution text NOT NULL DEFAULT '',
  track text NOT NULL DEFAULT '',
  is_sample boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_teams_id_event UNIQUE (id, event_id),
  CONSTRAINT chk_teams_code_format CHECK (team_code ~ '^[A-Z0-9-]{4,32}$')
);

DROP TRIGGER IF EXISTS trg_teams_updated_at ON public.teams;
CREATE TRIGGER trg_teams_updated_at
  BEFORE UPDATE ON public.teams
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. participants
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL,
  event_id uuid NOT NULL,
  full_name text NOT NULL,
  email text NOT NULL,
  phone text NOT NULL DEFAULT '',
  institution text NOT NULL DEFAULT '',
  department text NOT NULL DEFAULT '',
  year_of_study text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'member'
    CHECK (role IN ('leader', 'member')),
  is_sample boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_participants_team_event
    FOREIGN KEY (team_id, event_id)
    REFERENCES public.teams(id, event_id)
    ON DELETE CASCADE,
  CONSTRAINT chk_participants_email_nonempty CHECK (btrim(email) <> '' AND position('@' IN email) > 1)
);

-- ----------------------------------------------------------------------------
-- 8. registrations
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_code text NOT NULL UNIQUE,
  event_id uuid NOT NULL,
  team_id uuid NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'pending_payment'
    CHECK (status IN (
      'draft',
      'pending_payment',
      'payment_submitted',
      'verified',
      'rejected',
      'waitlisted',
      'cancelled'
    )),
  amount_due numeric(12, 2) NOT NULL DEFAULT 0,
  payment_required boolean NOT NULL DEFAULT true,
  notes text NOT NULL DEFAULT '',
  reviewed_by uuid REFERENCES public.admin_profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  is_sample boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_registrations_team_event
    FOREIGN KEY (team_id, event_id)
    REFERENCES public.teams(id, event_id)
    ON DELETE CASCADE,
  CONSTRAINT chk_registrations_code_format CHECK (registration_code ~ '^[A-Z0-9-]{4,32}$'),
  CONSTRAINT chk_registrations_amount_non_negative CHECK (amount_due >= 0)
);

DROP TRIGGER IF EXISTS trg_registrations_updated_at ON public.registrations;
CREATE TRIGGER trg_registrations_updated_at
  BEFORE UPDATE ON public.registrations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 9. payment_configs
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid REFERENCES public.events(id) ON DELETE SET NULL,
  label text NOT NULL,
  upi_id text NOT NULL DEFAULT '[UPI_ID]',
  upi_payee_name text NOT NULL DEFAULT '[IEDC_NAME]',
  bank_account_name text NOT NULL DEFAULT '[BANK_ACCOUNT_NAME]',
  bank_account_number text NOT NULL DEFAULT '[BANK_ACCOUNT_NUMBER]',
  bank_ifsc text NOT NULL DEFAULT '[BANK_IFSC]',
  bank_name text NOT NULL DEFAULT '[BANK_NAME]',
  instructions text NOT NULL DEFAULT '',
  is_dummy boolean NOT NULL DEFAULT true,
  active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_payment_configs_updated_at ON public.payment_configs;
CREATE TRIGGER trg_payment_configs_updated_at
  BEFORE UPDATE ON public.payment_configs
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 10. payment_submissions
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id uuid NOT NULL REFERENCES public.registrations(id) ON DELETE CASCADE,
  payment_config_id uuid REFERENCES public.payment_configs(id) ON DELETE SET NULL,
  method text NOT NULL DEFAULT 'upi'
    CHECK (method IN ('upi', 'bank_transfer', 'cash', 'other')),
  transaction_ref text NOT NULL,
  amount_claimed numeric(12, 2) NOT NULL DEFAULT 0,
  payer_name text NOT NULL DEFAULT '',
  paid_at_label text NOT NULL DEFAULT '',
  screenshot_path text NOT NULL DEFAULT '',
  screenshot_mime text NOT NULL DEFAULT '',
  screenshot_size bigint NOT NULL DEFAULT 0,
  screenshot_sha256 text NOT NULL DEFAULT '',
  ocr_status text NOT NULL DEFAULT 'pending'
    CHECK (ocr_status IN ('pending', 'completed', 'failed', 'skipped')),
  ocr_raw_text text NOT NULL DEFAULT '',
  ocr_extracted_ref text NOT NULL DEFAULT '',
  ocr_extracted_amount numeric(12, 2),
  ocr_extracted_upi text NOT NULL DEFAULT '',
  ocr_extracted_date text NOT NULL DEFAULT '',
  ocr_confidence numeric(5, 2) NOT NULL DEFAULT 0,
  ocr_match_score numeric(5, 2) NOT NULL DEFAULT 0,
  ocr_flags jsonb NOT NULL DEFAULT '[]'::jsonb,
  verification_status text NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending', 'approved', 'rejected', 'flagged')),
  admin_notes text NOT NULL DEFAULT '',
  reviewed_by uuid REFERENCES public.admin_profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  is_sample boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_payment_ref_length CHECK (char_length(btrim(transaction_ref)) >= 4),
  CONSTRAINT chk_payment_amount_positive CHECK (amount_claimed > 0),
  CONSTRAINT chk_payment_screenshot_size_non_negative CHECK (screenshot_size >= 0),
  CONSTRAINT chk_payment_ocr_confidence CHECK (ocr_confidence >= 0 AND ocr_confidence <= 100),
  CONSTRAINT chk_payment_ocr_match_score CHECK (ocr_match_score >= 0 AND ocr_match_score <= 100),
  CONSTRAINT chk_payment_ocr_flags_array CHECK (jsonb_typeof(ocr_flags) = 'array')
);

DROP TRIGGER IF EXISTS trg_payment_submissions_updated_at ON public.payment_submissions;
CREATE TRIGGER trg_payment_submissions_updated_at
  BEFORE UPDATE ON public.payment_submissions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 11. audit_logs
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_profile_id uuid REFERENCES public.admin_profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL DEFAULT '',
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip_address text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_audit_details_object CHECK (jsonb_typeof(details) = 'object')
);

-- ----------------------------------------------------------------------------
-- 12. rate_limits (atomic DB-backed window limiter)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rate_limits (
  key text PRIMARY KEY,
  count integer NOT NULL DEFAULT 0 CHECK (count >= 0),
  window_start timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- Template-First Safe Bootstrap (Placeholders ONLY — zero real or fake event data)
-- ----------------------------------------------------------------------------
INSERT INTO public.site_settings (key, value, category, label, description, input_type, default_placeholder)
VALUES
  ('event_name', '[EVENT_NAME]', 'identity', 'Event Name', 'Primary title displayed in the hero banner, navbar, and page titles.', 'text', '[EVENT_NAME]'),
  ('event_tagline', '[EVENT_TAGLINE]', 'identity', 'Event Tagline', 'Short subtitle shown below the main event name.', 'text', '[EVENT_TAGLINE]'),
  ('event_description', 'Configure this overview in Admin Dashboard -> Settings to describe your hackathon, innovation challenge, or technical event.', 'identity', 'Event Overview', 'Main summary paragraph shown in the landing page hero/about section.', 'textarea', 'Configure this overview in Admin Dashboard -> Settings to describe your hackathon, innovation challenge, or technical event.'),
  ('college_name', '[COLLEGE_NAME]', 'identity', 'Institution / College Name', 'Host institution name displayed in headers, footers, and registration forms.', 'text', '[COLLEGE_NAME]'),
  ('iedc_name', '[IEDC_NAME]', 'identity', 'Organizing Body / IEDC Name', 'Name of the organizing cell, club, or IEDC chapter.', 'text', '[IEDC_NAME]'),
  ('hero_badge', '[EVENT_EDITION_BADGE]', 'identity', 'Hero Badge Text', 'Short pill badge above the main headline (e.g. edition or format label).', 'text', '[EVENT_EDITION_BADGE]'),
  ('event_date', '[EVENT_DATE]', 'event', 'Event Date', 'Primary date label shown across the landing page.', 'text', '[EVENT_DATE]'),
  ('event_venue', '[EVENT_VENUE]', 'event', 'Event Venue', 'Physical campus location or online platform label.', 'text', '[EVENT_VENUE]'),
  ('registration_fee', '[REGISTRATION_FEE]', 'event', 'Registration Fee Label', 'Display label for registration fee summary (per-event fees are configured inside each event).', 'text', '[REGISTRATION_FEE]'),
  ('team_size', '[TEAM_SIZE]', 'event', 'Team Size Label', 'Display label for allowed team size summary (enforced numerically per event).', 'text', '[TEAM_SIZE]'),
  ('prize_pool_label', '[PRIZE_POOL_AMOUNT]', 'event', 'Prize Pool Summary', 'Optional highlight displayed in the landing page stats strip.', 'text', '[PRIZE_POOL_AMOUNT]'),
  ('registration_deadline_label', '[REGISTRATION_DEADLINE]', 'event', 'Registration Deadline', 'Displayed registration cutoff label.', 'text', '[REGISTRATION_DEADLINE]'),
  ('contact_email', '[CONTACT_EMAIL]', 'contact', 'Contact Email', 'Official inquiry email displayed in the footer and support sections.', 'email', '[CONTACT_EMAIL]'),
  ('contact_number', '[CONTACT_NUMBER]', 'contact', 'Contact Phone Number', 'Coordinator phone number for participant inquiries.', 'text', '[CONTACT_NUMBER]'),
  ('contact_address', '[EVENT_VENUE], [COLLEGE_NAME]', 'contact', 'Venue Address', 'Full address displayed in the contact/footer section.', 'textarea', '[EVENT_VENUE], [COLLEGE_NAME]'),
  ('website_url', '[WEBSITE_URL]', 'contact', 'Institution / Event Website URL', 'Optional external link displayed in the footer.', 'url', '[WEBSITE_URL]'),
  ('social_instagram', '[INSTAGRAM_URL]', 'contact', 'Instagram URL', 'Optional social profile link.', 'url', '[INSTAGRAM_URL]'),
  ('social_linkedin', '[LINKEDIN_URL]', 'contact', 'LinkedIn URL', 'Optional social profile link.', 'url', '[LINKEDIN_URL]'),
  ('brand_short_code', 'EH', 'appearance', 'Brand Monogram', '1-3 character emblem displayed next to the event name in the header.', 'text', 'EH'),
  ('accent_color', 'indigo', 'appearance', 'Accent Theme', 'Theme accent key: indigo, emerald, sky, amber, or violet.', 'text', 'indigo'),
  ('footer_text', 'Powered by IEDC EventHub — Configurable Event Platform Template.', 'appearance', 'Footer Attribution Text', 'Footer note rendered below the contact block.', 'text', 'Powered by IEDC EventHub — Configurable Event Platform Template.'),
  ('template_mode', 'true', 'template', 'Template Mode Banner', 'Show a subtle notice when running with placeholder or sample template data.', 'boolean', 'true'),
  ('global_banner_text', '', 'template', 'Global Announcement Banner', 'Optional top banner shown on all public pages. Leave empty to hide.', 'text', ''),
  ('registration_enabled_globally', 'true', 'template', 'Allow Public Registrations', 'Master switch to pause or open new team registrations across all events.', 'boolean', 'true'),
  ('payment_verification_note', 'After transferring the registration fee, upload a clear payment screenshot and enter the exact transaction/UTR reference. Organizers will verify your submission manually.', 'template', 'Payment Instructions Note', 'Shown above the manual payment submission form.', 'textarea', 'After transferring the registration fee, upload a clear payment screenshot and enter the exact transaction/UTR reference. Organizers will verify your submission manually.')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.payment_configs (
  event_id, label, upi_id, upi_payee_name,
  bank_account_name, bank_account_number, bank_ifsc, bank_name,
  instructions, is_dummy, active
)
SELECT
  NULL,
  '[DEFAULT_DUMMY_PAYMENT_CONFIG]',
  '[UPI_ID]',
  '[IEDC_NAME]',
  '[BANK_ACCOUNT_NAME]',
  '[BANK_ACCOUNT_NUMBER]',
  '[BANK_IFSC]',
  '[BANK_NAME]',
  'TEMPLATE PLACEHOLDER: Configure your official UPI ID and/or bank transfer details in Admin Dashboard -> Payments -> Payment Configuration before going live. Never accept real payments while marked as Dummy/Test.',
  true,
  true
WHERE NOT EXISTS (SELECT 1 FROM public.payment_configs);
