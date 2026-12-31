import type { DatabaseSync } from "node:sqlite";

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS site_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'identity',
  label TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  input_type TEXT NOT NULL DEFAULT 'text',
  default_placeholder TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Hackathon',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'closed', 'archived')),
  date_label TEXT NOT NULL DEFAULT '[EVENT_DATE]',
  start_at TEXT,
  end_at TEXT,
  venue TEXT NOT NULL DEFAULT '[EVENT_VENUE]',
  mode TEXT NOT NULL DEFAULT 'Offline',
  team_size_min INTEGER NOT NULL DEFAULT 1,
  team_size_max INTEGER NOT NULL DEFAULT 4,
  team_size_label TEXT NOT NULL DEFAULT '[TEAM_SIZE]',
  registration_fee REAL NOT NULL DEFAULT 0,
  registration_fee_label TEXT NOT NULL DEFAULT '[REGISTRATION_FEE]',
  max_teams INTEGER NOT NULL DEFAULT 100,
  registration_open INTEGER NOT NULL DEFAULT 1,
  rules_json TEXT NOT NULL DEFAULT '[]',
  schedule_json TEXT NOT NULL DEFAULT '[]',
  prizes_json TEXT NOT NULL DEFAULT '[]',
  sponsors_json TEXT NOT NULL DEFAULT '[]',
  tracks_json TEXT NOT NULL DEFAULT '[]',
  faqs_json TEXT NOT NULL DEFAULT '[]',
  is_featured INTEGER NOT NULL DEFAULT 0,
  is_sample INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER REFERENCES events(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'info' CHECK (priority IN ('info', 'important', 'urgent')),
  published INTEGER NOT NULL DEFAULT 1,
  pinned INTEGER NOT NULL DEFAULT 0,
  is_sample INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS teams (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  team_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  institution TEXT NOT NULL DEFAULT '',
  track TEXT NOT NULL DEFAULT '',
  is_sample INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS participants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  institution TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  year_of_study TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('leader', 'member')),
  is_sample INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_participants_event_email ON participants(event_id, email);
CREATE INDEX IF NOT EXISTS idx_participants_team ON participants(team_id);

CREATE TABLE IF NOT EXISTS admin_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'organizer' CHECK (role IN ('super_admin', 'organizer', 'verifier')),
  password_hash TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  last_login_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS admin_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  ip_address TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_user ON admin_sessions(user_id);

CREATE TABLE IF NOT EXISTS registrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  registration_code TEXT NOT NULL UNIQUE,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending_payment' CHECK (
    status IN ('draft', 'pending_payment', 'payment_submitted', 'verified', 'rejected', 'waitlisted', 'cancelled')
  ),
  review_status TEXT NOT NULL DEFAULT 'pending' CHECK (
    review_status IN ('pending', 'approved', 'declined')
  ),
  review_reason TEXT NOT NULL DEFAULT '',
  review_decided_by INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  review_decided_at TEXT,
  amount_due REAL NOT NULL DEFAULT 0,
  payment_required INTEGER NOT NULL DEFAULT 1,
  notes TEXT NOT NULL DEFAULT '',
  reviewed_by INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  reviewed_at TEXT,
  is_sample INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_registrations_event_status ON registrations(event_id, status);

CREATE TABLE IF NOT EXISTS payment_configs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER REFERENCES events(id) ON DELETE SET NULL,
  label TEXT NOT NULL,
  upi_id TEXT NOT NULL DEFAULT '[UPI_ID]',
  upi_payee_name TEXT NOT NULL DEFAULT '[IEDC_NAME]',
  bank_account_name TEXT NOT NULL DEFAULT '[BANK_ACCOUNT_NAME]',
  bank_account_number TEXT NOT NULL DEFAULT '[BANK_ACCOUNT_NUMBER]',
  bank_ifsc TEXT NOT NULL DEFAULT '[BANK_IFSC]',
  bank_name TEXT NOT NULL DEFAULT '[BANK_NAME]',
  instructions TEXT NOT NULL DEFAULT '',
  is_dummy INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS payment_submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  registration_id INTEGER NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
  payment_config_id INTEGER REFERENCES payment_configs(id) ON DELETE SET NULL,
  method TEXT NOT NULL DEFAULT 'upi' CHECK (method IN ('upi', 'bank_transfer', 'cash', 'other')),
  transaction_ref TEXT NOT NULL,
  amount_claimed REAL NOT NULL DEFAULT 0,
  payer_name TEXT NOT NULL DEFAULT '',
  paid_at_label TEXT NOT NULL DEFAULT '',
  screenshot_path TEXT NOT NULL DEFAULT '',
  screenshot_mime TEXT NOT NULL DEFAULT '',
  screenshot_size INTEGER NOT NULL DEFAULT 0,
  screenshot_sha256 TEXT NOT NULL DEFAULT '',
  ocr_status TEXT NOT NULL DEFAULT 'pending' CHECK (ocr_status IN ('pending', 'completed', 'failed', 'skipped')),
  ocr_raw_text TEXT NOT NULL DEFAULT '',
  ocr_extracted_ref TEXT NOT NULL DEFAULT '',
  ocr_extracted_amount REAL,
  ocr_extracted_upi TEXT NOT NULL DEFAULT '',
  ocr_extracted_date TEXT NOT NULL DEFAULT '',
  ocr_confidence REAL NOT NULL DEFAULT 0,
  ocr_match_score REAL NOT NULL DEFAULT 0,
  ocr_flags_json TEXT NOT NULL DEFAULT '[]',
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'approved', 'rejected', 'flagged')),
  admin_notes TEXT NOT NULL DEFAULT '',
  reviewed_by INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  reviewed_at TEXT,
  is_sample INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_payment_submissions_reg ON payment_submissions(registration_id);
CREATE INDEX IF NOT EXISTS idx_payment_submissions_ref ON payment_submissions(transaction_ref);
CREATE INDEX IF NOT EXISTS idx_payment_submissions_sha ON payment_submissions(screenshot_sha256);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_user_id INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL DEFAULT '',
  details_json TEXT NOT NULL DEFAULT '{}',
  ip_address TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  window_start INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS participant_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL DEFAULT '',
  college TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  last_login_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS participant_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL UNIQUE,
  participant_id INTEGER NOT NULL REFERENCES participant_accounts(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  ip_address TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_participant_sessions_participant ON participant_sessions(participant_id);
`;

export function applyMigrations(db: DatabaseSync) {
  db.exec(SCHEMA_SQL);
  db.prepare(
    "INSERT OR IGNORE INTO schema_migrations (version, name) VALUES (?, ?)"
  ).run(1, "initial_eventhub_schema");
}
