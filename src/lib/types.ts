export type EntityId = number | string;

export type EventStatus = "draft" | "published" | "closed" | "archived";
export type AnnouncementPriority = "info" | "important" | "urgent";
export type RegistrationStatus =
  | "draft"
  | "pending_payment"
  | "payment_submitted"
  | "verified"
  | "rejected"
  | "waitlisted"
  | "cancelled";

export type RegistrationReviewStatus = "pending" | "approved" | "declined";

export type PaymentMethod = "upi" | "bank_transfer" | "cash" | "other";
export type OcrStatus = "pending" | "completed" | "failed" | "skipped";
export type VerificationStatus = "pending" | "approved" | "rejected" | "flagged";
export type AdminRole = "super_admin" | "organizer" | "verifier";
export type SettingInputType = "text" | "textarea" | "email" | "url" | "color" | "boolean" | "number";

export interface SiteSetting {
  key: string;
  value: string;
  category: string;
  label: string;
  description: string;
  input_type: SettingInputType;
  default_placeholder: string;
  updated_at: string;
}

export interface EventRule {
  title: string;
  description: string;
}

export interface EventScheduleItem {
  day: string;
  time: string;
  title: string;
  description: string;
  location?: string;
}

export interface EventPrize {
  rank: string;
  title: string;
  amount: string;
  description?: string;
}

export interface EventSponsor {
  name: string;
  tier: string;
  website?: string;
  logo_url?: string;
}

export interface EventTrack {
  name: string;
  description: string;
}

export interface EventFaq {
  question: string;
  answer: string;
}

export interface EventRecord {
  id: EntityId;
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
  registration_fee: number;
  registration_fee_label: string;
  max_teams: number;
  registration_open: number;
  rules_json: string;
  schedule_json: string;
  prizes_json: string;
  sponsors_json: string;
  tracks_json: string;
  faqs_json: string;
  is_featured: number;
  is_sample: number;
  created_at: string;
  updated_at: string;
}

export interface ParsedEvent extends Omit<
  EventRecord,
  "rules_json" | "schedule_json" | "prizes_json" | "sponsors_json" | "tracks_json" | "faqs_json" | "registration_open" | "is_featured" | "is_sample"
> {
  rules: EventRule[];
  schedule: EventScheduleItem[];
  prizes: EventPrize[];
  sponsors: EventSponsor[];
  tracks: EventTrack[];
  faqs: EventFaq[];
  registration_open: boolean;
  is_featured: boolean;
  is_sample: boolean;
  registered_teams_count?: number;
}

export interface AnnouncementRecord {
  id: EntityId;
  event_id: EntityId | null;
  title: string;
  body: string;
  priority: AnnouncementPriority;
  published: number;
  pinned: number;
  is_sample: number;
  created_at: string;
  updated_at: string;
  event_title?: string | null;
}

export interface TeamRecord {
  id: EntityId;
  event_id: EntityId;
  team_code: string;
  name: string;
  institution: string;
  track: string;
  is_sample: number;
  created_at: string;
}

export interface ParticipantRecord {
  id: EntityId;
  team_id: EntityId;
  event_id: EntityId;
  full_name: string;
  email: string;
  phone: string;
  institution: string;
  department: string;
  year_of_study: string;
  role: "leader" | "member";
  is_sample: number;
  created_at: string;
}

export interface RegistrationRecord {
  id: EntityId;
  registration_code: string;
  event_id: EntityId;
  team_id: EntityId;
  status: RegistrationStatus;
  amount_due: number;
  payment_required: number;
  notes: string;
  reviewed_by: EntityId | null;
  reviewed_at: string | null;
  is_sample: number;
  created_at: string;
  updated_at: string;
}

export interface PaymentConfigRecord {
  id: EntityId;
  event_id: EntityId | null;
  label: string;
  upi_id: string;
  upi_payee_name: string;
  bank_account_name: string;
  bank_account_number: string;
  bank_ifsc: string;
  bank_name: string;
  instructions: string;
  is_dummy: number;
  active: number;
  updated_at: string;
}

export interface OcrFlag {
  code: string;
  severity: "ok" | "warn" | "error";
  message: string;
}

export interface PaymentSubmissionRecord {
  id: EntityId;
  registration_id: EntityId;
  payment_config_id: EntityId | null;
  method: PaymentMethod;
  transaction_ref: string;
  amount_claimed: number;
  payer_name: string;
  paid_at_label: string;
  screenshot_path: string;
  screenshot_mime: string;
  screenshot_size: number;
  screenshot_sha256: string;
  ocr_status: OcrStatus;
  ocr_raw_text: string;
  ocr_extracted_ref: string;
  ocr_extracted_amount: number | null;
  ocr_extracted_upi: string;
  ocr_extracted_date: string;
  ocr_confidence: number;
  ocr_match_score: number;
  ocr_flags_json: string;
  verification_status: VerificationStatus;
  admin_notes: string;
  reviewed_by: EntityId | null;
  reviewed_at: string | null;
  is_sample: number;
  created_at: string;
  updated_at: string;
}

export interface AdminUser {
  id: EntityId;
  auth_user_id?: string | null;
  email: string;
  full_name: string;
  role: AdminRole;
  active: number;
  last_login_at: string | null;
  created_at: string;
}

export interface AuditLogRecord {
  id: EntityId;
  admin_user_id: EntityId | null;
  admin_email?: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  details_json: string;
  ip_address: string;
  created_at: string;
}

export interface PlaceholderIssue {
  source: "setting" | "event" | "payment_config";
  id: string;
  field: string;
  label: string;
  token: string;
  editPath: string;
}
