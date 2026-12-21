import type {
  AdminRole,
  AnnouncementPriority,
  EventFaq,
  EventPrize,
  EventRule,
  EventScheduleItem,
  EventSponsor,
  EventStatus,
  EventTrack,
  OcrFlag,
  OcrStatus,
  PaymentMethod,
  RegistrationStatus,
  SettingInputType,
  VerificationStatus,
} from "../types";

export interface SupabaseSiteSettingRow {
  key: string;
  value: string;
  category: string;
  label: string;
  description: string;
  input_type: SettingInputType;
  default_placeholder: string;
  updated_at: string;
}

export interface SupabaseEventRow {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  description: string;
  category: string;
  status: EventStatus;
  date_label: string;
  start_at: string | null;
  end_at: string | null;
  venue: string;
  mode: string;
  team_size_min: number;
  team_size_max: number;
  team_size_label: string;
  registration_fee: number | string;
  registration_fee_label: string;
  max_teams: number;
  registration_open: boolean;
  rules: EventRule[];
  schedule: EventScheduleItem[];
  prizes: EventPrize[];
  sponsors: EventSponsor[];
  tracks: EventTrack[];
  faqs: EventFaq[];
  is_featured: boolean;
  is_sample: boolean;
  created_at: string;
  updated_at: string;
}

export interface SupabaseAnnouncementRow {
  id: string;
  event_id: string | null;
  title: string;
  body: string;
  priority: AnnouncementPriority;
  published: boolean;
  pinned: boolean;
  is_sample: boolean;
  created_at: string;
  updated_at: string;
  events?: { title: string } | null;
}

export interface SupabaseAdminProfileRow {
  id: string;
  auth_user_id: string | null;
  email: string;
  full_name: string;
  role: AdminRole;
  password_hash: string | null;
  active: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SupabaseTeamRow {
  id: string;
  event_id: string;
  team_code: string;
  name: string;
  institution: string;
  track: string;
  is_sample: boolean;
  created_at: string;
  updated_at: string;
}

export interface SupabaseParticipantRow {
  id: string;
  team_id: string;
  event_id: string;
  full_name: string;
  email: string;
  phone: string;
  institution: string;
  department: string;
  year_of_study: string;
  role: "leader" | "member";
  is_sample: boolean;
  created_at: string;
}

export interface SupabaseRegistrationRow {
  id: string;
  registration_code: string;
  event_id: string;
  team_id: string;
  status: RegistrationStatus;
  amount_due: number | string;
  payment_required: boolean;
  notes: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  is_sample: boolean;
  created_at: string;
  updated_at: string;
}

export interface SupabasePaymentConfigRow {
  id: string;
  event_id: string | null;
  label: string;
  upi_id: string;
  upi_payee_name: string;
  bank_account_name: string;
  bank_account_number: string;
  bank_ifsc: string;
  bank_name: string;
  instructions: string;
  is_dummy: boolean;
  active: boolean;
  updated_at: string;
}

export interface SupabasePaymentSubmissionRow {
  id: string;
  registration_id: string;
  payment_config_id: string | null;
  method: PaymentMethod;
  transaction_ref: string;
  amount_claimed: number | string;
  payer_name: string;
  paid_at_label: string;
  screenshot_path: string;
  screenshot_mime: string;
  screenshot_size: number;
  screenshot_sha256: string;
  ocr_status: OcrStatus;
  ocr_raw_text: string;
  ocr_extracted_ref: string;
  ocr_extracted_amount: number | string | null;
  ocr_extracted_upi: string;
  ocr_extracted_date: string;
  ocr_confidence: number | string;
  ocr_match_score: number | string;
  ocr_flags: OcrFlag[];
  verification_status: VerificationStatus;
  admin_notes: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  is_sample: boolean;
  created_at: string;
  updated_at: string;
}

export interface SupabaseAuditLogRow {
  id: string;
  admin_profile_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  details: Record<string, unknown>;
  ip_address: string;
  created_at: string;
  admin_profiles?: { email: string } | null;
}
