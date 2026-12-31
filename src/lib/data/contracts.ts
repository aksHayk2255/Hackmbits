import type {
  AdminRole,
  AdminUser,
  AnnouncementPriority,
  AnnouncementRecord,
  AuditLogRecord,
  EntityId,
  EventFaq,
  EventPrize,
  EventRecord,
  EventRule,
  EventScheduleItem,
  EventSponsor,
  EventStatus,
  EventTrack,
  OcrFlag,
  OcrStatus,
  ParsedEvent,
  ParticipantRecord,
  PaymentConfigRecord,
  PaymentMethod,
  RegistrationReviewStatus,
  RegistrationStatus,
  SiteSetting,
  TeamRecord,
  VerificationStatus,
} from "../types";

// ============================================================================
// Shared DTOs & Filter Types (DB-agnostic, SQLite number + Supabase UUID)
// ============================================================================

export interface EventWriteInput {
  slug: string;
  title: string;
  tagline: string;
  description: string;
  category: string;
  status: EventStatus;
  date_label: string;
  start_at?: string | null;
  end_at?: string | null;
  venue: string;
  mode: string;
  team_size_min: number;
  team_size_max: number;
  team_size_label: string;
  registration_fee: number;
  registration_fee_label: string;
  max_teams: number;
  registration_open: boolean;
  is_featured: boolean;
  rules: EventRule[];
  schedule: EventScheduleItem[];
  prizes: EventPrize[];
  sponsors: EventSponsor[];
  tracks: EventTrack[];
  faqs: EventFaq[];
}

export interface AnnouncementWriteInput {
  event_id: EntityId | null;
  title: string;
  body: string;
  priority: AnnouncementPriority;
  published: boolean;
  pinned: boolean;
}

export interface TeamWriteInput {
  event_id: EntityId;
  team_code: string;
  name: string;
  institution: string;
  track: string;
  is_sample?: boolean;
}

export interface ParticipantWriteInput {
  team_id: EntityId;
  event_id: EntityId;
  full_name: string;
  email: string;
  phone: string;
  institution: string;
  department: string;
  year_of_study: string;
  role: "leader" | "member";
  is_sample?: boolean;
}

export interface RegistrationMemberInput {
  full_name: string;
  email: string;
  phone: string;
  institution: string;
  department: string;
  year_of_study: string;
}

export interface RegisterTeamAtomicInput {
  event_id: EntityId;
  max_teams: number;
  team_code: string;
  team_name: string;
  institution: string;
  track: string;
  registration_code: string;
  amount_due: number;
  payment_required: boolean;
  members: RegistrationMemberInput[];
}

export interface RegisterTeamAtomicResult {
  team_id: EntityId;
  registration_id: EntityId;
  registration_code: string;
  team_code: string;
  status: RegistrationStatus;
  payment_required: boolean;
  amount_due: number;
  leader_email: string;
}

export interface AdminRegistrationFilters {
  eventId?: EntityId;
  status?: string;
  reviewStatus?: RegistrationReviewStatus | "all";
  sample?: "only" | "exclude" | "all";
  search?: string;
  limit?: number;
  offset?: number;
}

export interface AdminRegistrationRow {
  id: EntityId;
  registration_code: string;
  event_id: EntityId;
  team_id: EntityId;
  status: RegistrationStatus;
  review_status: RegistrationReviewStatus;
  review_reason: string;
  review_decided_by: EntityId | null;
  review_decided_by_name: string | null;
  review_decided_at: string | null;
  review_schema_ready?: boolean;
  amount_due: number;
  payment_required: number;
  notes: string;
  is_sample: number;
  created_at: string;
  updated_at: string;
  reviewed_at: string | null;
  event_title: string;
  team_code: string;
  team_name: string;
  institution: string;
  track: string;
  member_count: number;
  leader_email: string | null;
  leader_name: string | null;
  leader_phone: string | null;
  latest_payment_status: string | null;
  members: Array<{
    id: EntityId;
    full_name: string;
    email: string;
    phone: string;
    institution: string;
    department: string;
    year_of_study: string;
    role: "leader" | "member";
  }>;
}

export interface RegistrationExportRow {
  registration_code: string;
  event_title: string;
  team_code: string;
  team_name: string;
  institution: string;
  track: string;
  status: string;
  amount_due: number;
  is_sample: number;
  leader_name: string | null;
  leader_email: string | null;
  leader_phone: string | null;
  member_count: number;
  created_at: string;
}

export interface RegistrationPaymentInfoRow {
  id: EntityId;
  registration_code: string;
  event_id: EntityId;
  status: RegistrationStatus;
  amount_due: number;
  payment_required: number;
  is_sample: number;
  created_at: string;
  event_title: string;
  event_slug: string;
  registration_fee_label: string;
  team_name: string;
  team_code: string;
  team_id?: EntityId;
  member_count?: number;
}

export interface RegistrationLeaderMatch {
  id: EntityId;
  registration_code: string;
  event_id: EntityId;
  team_id: EntityId;
  status: RegistrationStatus;
  amount_due: number;
  payment_required: number;
}

export interface RegistrationStatusLookupRow {
  id: EntityId;
  registration_code: string;
  status: RegistrationStatus;
  review_status: RegistrationReviewStatus;
  review_reason: string;
  review_decided_at: string | null;
  amount_due: number;
  payment_required: number;
  is_sample: number;
  created_at: string;
  updated_at: string;
  event_title: string;
  event_slug: string;
  date_label: string;
  venue: string;
  team_id: EntityId;
  team_code: string;
  team_name: string;
  institution: string;
  track: string;
}

export interface PublicSubmissionSummary {
  id: EntityId;
  method: PaymentMethod;
  transaction_ref: string;
  amount_claimed: number;
  paid_at_label: string;
  ocr_status: OcrStatus;
  ocr_match_score: number;
  verification_status: VerificationStatus;
  rejection_reason: string;
  created_at: string;
  reviewed_at: string | null;
}

export interface AdminPaymentSubmissionView {
  id: EntityId;
  registration_id: EntityId;
  payment_config_id: EntityId | null;
  registration_code: string;
  expected_amount: number;
  registration_status: string;
  event_title: string;
  team_name: string;
  team_code: string;
  leader_email: string | null;
  leader_name: string | null;
  leader_phone?: string | null;
  member_count?: number;
  members?: Array<{
    id: EntityId;
    full_name: string;
    email: string;
    phone: string;
    institution: string;
    department: string;
    role: "leader" | "member";
  }>;
  reviewer_name: string | null;
  method: PaymentMethod;
  transaction_ref: string;
  amount_claimed: number;
  payer_name: string;
  paid_at_label: string;
  screenshot_path: string;
  screenshot_mime: string;
  screenshot_size: number;
  screenshot_sha256: string;
  has_screenshot: boolean;
  ocr_status: OcrStatus;
  ocr_raw_text: string;
  ocr_extracted_ref: string;
  ocr_extracted_amount: number | null;
  ocr_extracted_upi: string;
  ocr_extracted_date: string;
  ocr_confidence: number;
  ocr_match_score: number;
  ocr_flags_json: string;
  ocr_flags: OcrFlag[];
  verification_status: VerificationStatus;
  admin_notes: string;
  reviewed_by: EntityId | null;
  reviewed_at: string | null;
  is_sample: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreatePaymentSubmissionInput {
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
  ocr_flags: OcrFlag[];
  verification_status: VerificationStatus;
}

export interface UpdatePaymentOcrInput {
  ocr_status: OcrStatus;
  ocr_raw_text: string;
  ocr_extracted_ref: string;
  ocr_extracted_amount: number | null;
  ocr_extracted_upi: string;
  ocr_extracted_date: string;
  ocr_confidence: number;
  ocr_match_score: number;
  ocr_flags: OcrFlag[];
}

export interface PaymentForOcrRow {
  id: EntityId;
  registration_id: EntityId;
  event_id: EntityId;
  amount_due: number;
  transaction_ref: string;
  amount_claimed: number;
  screenshot_path: string;
  screenshot_sha256: string;
}

export interface PaymentScreenshotRow {
  screenshot_path: string;
  screenshot_mime: string;
}

export interface PaymentConfigWriteInput {
  id?: EntityId;
  event_id: EntityId | null;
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
}

export interface AdminUserWithHash extends AdminUser {
  password_hash: string;
}

export interface CreateAdminUserInput {
  email: string;
  full_name: string;
  role: AdminRole;
  password_hash: string | null;
  auth_user_id?: string | null;
}

export interface CreateAuditLogInput {
  admin_user_id: EntityId | null;
  action: string;
  entity_type: string;
  entity_id?: EntityId;
  details?: Record<string, unknown>;
  ip_address?: string;
}

export interface SampleCountsMap {
  [table: string]: { sample: number; live: number };
}

export interface ClearedSampleCounts {
  pay: number;
  reg: number;
  part: number;
  team: number;
  ann: number;
  evt: number;
}

export interface RateLimitCheckResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

// ============================================================================
// Repository Interfaces (10 Core Domains + System)
// ============================================================================

export interface EventsRepository {
  listPublished(): Promise<ParsedEvent[]>;
  listAllAdmin(): Promise<ParsedEvent[]>;
  listRaw(): Promise<EventRecord[]>;
  findBySlug(slug: string, includeUnpublished?: boolean): Promise<ParsedEvent | null>;
  findById(id: EntityId): Promise<ParsedEvent | null>;
  existsBySlug(slug: string, excludeId?: EntityId): Promise<boolean>;
  existsById(id: EntityId): Promise<boolean>;
  create(input: EventWriteInput): Promise<EntityId>;
  update(id: EntityId, input: EventWriteInput): Promise<boolean>;
  delete(id: EntityId): Promise<boolean>;
  countAll(): Promise<number>;
}

export interface AnnouncementsRepository {
  listPublished(limit?: number): Promise<AnnouncementRecord[]>;
  listAllAdmin(): Promise<AnnouncementRecord[]>;
  findById(id: EntityId): Promise<AnnouncementRecord | null>;
  create(input: AnnouncementWriteInput): Promise<AnnouncementRecord>;
  update(id: EntityId, input: AnnouncementWriteInput): Promise<AnnouncementRecord | null>;
  delete(id: EntityId): Promise<boolean>;
}

export interface TeamsRepository {
  findById(id: EntityId): Promise<TeamRecord | null>;
  listByEvent(eventId: EntityId): Promise<TeamRecord[]>;
  create(input: TeamWriteInput): Promise<EntityId>;
  countAll(): Promise<number>;
}

export interface ParticipantsRepository {
  listByTeam(teamId: EntityId): Promise<ParticipantRecord[]>;
  listPublicRosterByTeam(
    teamId: EntityId
  ): Promise<
    Array<{
      full_name: string;
      role: "leader" | "member";
      institution: string;
      department: string;
      year_of_study: string;
    }>
  >;
  findActiveByEventAndEmail(
    eventId: EntityId,
    email: string
  ): Promise<{ id: EntityId } | null>;
  create(input: ParticipantWriteInput): Promise<EntityId>;
  countAll(): Promise<number>;
}

export interface LiveRegistrationCounts {
  activeRegistrations: number;
  activeTeams: number;
  activeParticipants: number;
}

export interface RegistrationsRepository {
  countActiveByEvent(eventId: EntityId): Promise<number>;
  countAllNonCancelled(): Promise<number>;
  getLiveCounts(): Promise<LiveRegistrationCounts>;
  findPaymentInfoByCode(code: string): Promise<RegistrationPaymentInfoRow | null>;
  findByCodeAndLeaderEmail(
    code: string,
    leaderEmail: string
  ): Promise<RegistrationLeaderMatch | null>;
  findStatusLookup(
    code: string,
    leaderEmail: string
  ): Promise<RegistrationStatusLookupRow | null>;
  listAdmin(filters: AdminRegistrationFilters): Promise<AdminRegistrationRow[]>;
  listRecentSummary(limit?: number): Promise<Array<Record<string, unknown>>>;
  listForCsvExport(): Promise<RegistrationExportRow[]>;
  registerTeamAtomic(input: RegisterTeamAtomicInput): Promise<RegisterTeamAtomicResult>;
  updateStatus(
    id: EntityId,
    status: RegistrationStatus,
    notes: string,
    reviewedBy: EntityId
  ): Promise<boolean>;
  decideReview(input: {
    id: EntityId;
    decision: "approved" | "declined";
    reason: string;
    decidedBy: EntityId;
  }): Promise<{ ok: true } | { ok: false; code: "NOT_FOUND" | "ALREADY_DECIDED" | "SCHEMA_MISSING" }>;
  deleteCascadeById(
    id: EntityId
  ): Promise<{
    deleted: boolean;
    registration_code?: string;
    team_name?: string;
    screenshot_paths: string[];
  }>;
}

export interface PaymentsRepository {
  listAdmin(statusFilter?: string): Promise<AdminPaymentSubmissionView[]>;
  listPendingQueueSummary(limit?: number): Promise<Array<Record<string, unknown>>>;
  listPublicSummaryByRegistration(
    registrationId: EntityId
  ): Promise<PublicSubmissionSummary[]>;
  findForOcr(id: EntityId): Promise<PaymentForOcrRow | null>;
  findScreenshot(id: EntityId): Promise<PaymentScreenshotRow | null>;
  findByIdBasic(id: EntityId): Promise<{ id: EntityId; registration_id: EntityId } | null>;
  countDuplicateTransactionRef(
    transactionRef: string,
    excludeRegistrationId: EntityId
  ): Promise<number>;
  countDuplicateScreenshotHash(
    sha256: string,
    excludeRegistrationId: EntityId
  ): Promise<number>;
  countPendingOrFlagged(): Promise<number>;
  sumApprovedAmount(): Promise<number>;
  createSubmissionAndMarkRegistration(input: CreatePaymentSubmissionInput): Promise<EntityId>;
  updateOcrResult(id: EntityId, input: UpdatePaymentOcrInput): Promise<boolean>;
  reviewPaymentAtomic(input: {
    submission_id: EntityId;
    registration_id: EntityId;
    verification_status: VerificationStatus;
    admin_notes: string;
    reviewed_by: EntityId;
    ip_address?: string;
  }): Promise<void>;
}

export interface PaymentConfigsRepository {
  findActiveForEvent(eventId?: EntityId | null): Promise<PaymentConfigRecord | null>;
  listAll(): Promise<PaymentConfigRecord[]>;
  upsert(input: PaymentConfigWriteInput): Promise<EntityId>;
}

export interface AdminUsersRepository {
  countAll(): Promise<number>;
  listAll(): Promise<AdminUser[]>;
  findById(id: EntityId): Promise<AdminUser | null>;
  findByAuthUserId(authUserId: string): Promise<AdminUser | null>;
  findByEmailWithHash(email: string): Promise<AdminUserWithHash | null>;
  existsByEmail(email: string): Promise<boolean>;
  create(input: CreateAdminUserInput): Promise<EntityId>;
  updateActive(id: EntityId, active: boolean): Promise<void>;
  updateRole(id: EntityId, role: AdminRole): Promise<void>;
  updatePasswordHash(id: EntityId, passwordHash: string): Promise<void>;
  updateLastLogin(id: EntityId): Promise<void>;
  linkAuthUserId(id: EntityId, authUserId: string): Promise<void>;
  createSession(params: {
    tokenHash: string;
    userId: EntityId;
    expiresAtSql: string;
    ipAddress: string;
    userAgent: string;
  }): Promise<void>;
  deleteSessionByTokenHash(tokenHash: string): Promise<void>;
  deleteSessionsByUserId(userId: EntityId): Promise<void>;
  findAdminByActiveSessionHash(tokenHash: string): Promise<AdminUser | null>;
}

export interface AuditLogsRepository {
  listRecent(limit?: number): Promise<AuditLogRecord[]>;
  create(input: CreateAuditLogInput): Promise<void>;
}

export interface SiteSettingsRepository {
  listAll(): Promise<SiteSetting[]>;
  getMap(): Promise<Record<string, string>>;
  updateMany(entries: Array<[string, string]>): Promise<string[]>;
}

export interface SystemRepository {
  ping(): Promise<void>;
  checkRateLimit(
    key: string,
    maxRequests: number,
    windowSeconds: number
  ): Promise<RateLimitCheckResult>;
  getSampleCounts(): Promise<SampleCountsMap>;
  clearSampleData(): Promise<ClearedSampleCounts>;
}

export interface ParticipantAccount {
  id: EntityId;
  full_name: string;
  email: string;
  phone: string;
  college: string;
  active: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ParticipantAccountWithHash extends ParticipantAccount {
  password_hash: string;
}

export interface CreateParticipantAccountInput {
  full_name: string;
  email: string;
  phone: string;
  college: string;
  password_hash: string;
}

export interface ParticipantTeamSummary {
  registration_id: EntityId;
  registration_code: string;
  team_id: EntityId;
  event_id: EntityId;
  status: string;
  review_status: "pending" | "approved" | "declined";
  review_reason: string;
  amount_due: number;
  payment_required: number;
}

export interface ParticipantAuthRepository {
  findByEmailWithHash(email: string): Promise<ParticipantAccountWithHash | null>;
  findById(id: EntityId): Promise<ParticipantAccount | null>;
  existsByEmail(email: string): Promise<boolean>;
  create(input: CreateParticipantAccountInput): Promise<EntityId>;
  updateProfile(
    id: EntityId,
    input: { full_name: string; phone: string; college: string }
  ): Promise<void>;
  createSession(params: {
    tokenHash: string;
    participantId: EntityId;
    expiresAtIso: string;
    ipAddress: string;
    userAgent: string;
  }): Promise<void>;
  deleteSessionByTokenHash(tokenHash: string): Promise<void>;
  findBySessionTokenHash(tokenHash: string): Promise<ParticipantAccount | null>;
  findTeamByLeaderAccount(
    participantId: EntityId,
    leaderEmail: string
  ): Promise<ParticipantTeamSummary | null>;
}

export interface DataLayer {
  readonly provider: "sqlite" | "supabase";
  readonly events: EventsRepository;
  readonly announcements: AnnouncementsRepository;
  readonly teams: TeamsRepository;
  readonly participants: ParticipantsRepository;
  readonly registrations: RegistrationsRepository;
  readonly payments: PaymentsRepository;
  readonly paymentConfigs: PaymentConfigsRepository;
  readonly adminUsers: AdminUsersRepository;
  readonly auditLogs: AuditLogsRepository;
  readonly siteSettings: SiteSettingsRepository;
  readonly system: SystemRepository;
  readonly participantAuth: ParticipantAuthRepository;
}
