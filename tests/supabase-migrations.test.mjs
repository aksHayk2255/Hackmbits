import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const MIGRATIONS_DIR = path.resolve(process.cwd(), "supabase", "migrations");
const SEED_PATH = path.resolve(process.cwd(), "supabase", "seed.sql");

function readMigration(filename) {
  return fs.readFileSync(path.join(MIGRATIONS_DIR, filename), "utf8");
}

function checkBalancedParens(sql, label) {
  // Strip single-quoted strings and -- line comments before counting parens
  const cleaned = sql
    .replace(/--.*$/gm, "")
    .replace(/'(?:''|[^'])*'/g, "''");
  let depth = 0;
  for (let i = 0; i < cleaned.length; i++) {
    if (cleaned[i] === "(") depth++;
    if (cleaned[i] === ")") depth--;
    assert.ok(depth >= 0, `${label}: unmatched closing parenthesis near char ${i}`);
  }
  assert.equal(depth, 0, `${label}: unbalanced parentheses (depth=${depth})`);
}

function checkBalancedDollarQuotes(sql, label) {
  const matches = sql.match(/\$\$/g) || [];
  assert.equal(matches.length % 2, 0, `${label}: unbalanced $$ dollar-quoting blocks`);
}

test("PostgreSQL migration files exist in versioned order with balanced SQL syntax", () => {
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  assert.deepEqual(files.slice(0, 3), [
    "20261221000001_initial_schema.sql",
    "20261221000002_integrity_constraints_and_indexes.sql",
    "20261221000003_atomic_rpc_functions.sql",
  ]);

  for (const f of files) {
    const sql = readMigration(f);
    checkBalancedParens(sql, f);
    checkBalancedDollarQuotes(sql, f);
  }
});

test("Migration 0001 defines all required tables with UUID PKs, timestamptz, JSONB, and FKs", () => {
  const sql = readMigration("20261221000001_initial_schema.sql");

  const requiredTables = [
    "site_settings",
    "events",
    "announcements",
    "admin_profiles",
    "admin_sessions",
    "teams",
    "participants",
    "registrations",
    "payment_configs",
    "payment_submissions",
    "audit_logs",
    "rate_limits",
  ];
  for (const table of requiredTables) {
    assert.match(
      sql,
      new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${table}\\b`),
      `Missing table public.${table}`
    );
  }

  // UUID PKs and PostgreSQL native types
  assert.match(sql, /id uuid PRIMARY KEY DEFAULT gen_random_uuid\(\)/);
  assert.match(sql, /timestamptz NOT NULL DEFAULT now\(\)/);
  assert.match(sql, /jsonb NOT NULL DEFAULT '\[\]'::jsonb/);
  assert.match(sql, /jsonb NOT NULL DEFAULT '\{\}'::jsonb/);
  assert.match(sql, /FOREIGN KEY \(team_id, event_id\)\s+REFERENCES public\.teams\(id, event_id\)/);
  assert.match(sql, /REFERENCES auth\.users\(id\) ON DELETE SET NULL/);

  // Template-first guarantee: placeholders only, zero real events/admins
  assert.match(sql, /\('event_name', '\[EVENT_NAME\]'/);
  assert.match(sql, /\('college_name', '\[COLLEGE_NAME\]'/);
  assert.match(sql, /'\[DEFAULT_DUMMY_PAYMENT_CONFIG\]'/);
  assert.doesNotMatch(sql, /INSERT INTO public\.events\b/i);
  assert.doesNotMatch(sql, /INSERT INTO public\.admin_profiles\b/i);
});

test("Migration 0002 defines partial unique indexes (allowing resubmissions) and duplicate-email trigger", () => {
  const sql = readMigration("20261221000002_integrity_constraints_and_indexes.sql");

  assert.match(sql, /uq_participants_team_lower_email/);
  assert.match(sql, /uq_participants_team_single_leader[\s\S]*?WHERE role = 'leader'/);
  assert.match(
    sql,
    /uq_payment_submissions_approved_ref[\s\S]*?WHERE verification_status = 'approved' AND is_sample = false/
  );
  assert.match(
    sql,
    /uq_payment_submissions_approved_sha256[\s\S]*?WHERE verification_status = 'approved'/
  );
  assert.match(sql, /uq_payment_configs_active_global/);
  assert.match(sql, /uq_payment_configs_active_event/);
  assert.match(sql, /enforce_unique_active_participant_email/);
  assert.match(sql, /FOR UPDATE/);
});

test("Migration 0003 defines locked, search_path-pinned atomic RPCs with restricted EXECUTE", () => {
  const sql = readMigration("20261221000003_atomic_rpc_functions.sql");

  for (const fn of [
    "register_team_atomic",
    "review_payment_atomic",
    "check_rate_limit_atomic",
  ]) {
    assert.match(sql, new RegExp(`CREATE OR REPLACE FUNCTION public\\.${fn}\\(`));
    assert.match(sql, new RegExp(`REVOKE ALL ON FUNCTION public\\.${fn}\\([\\s\\S]*?FROM PUBLIC`));
    assert.match(sql, new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${fn}\\([\\s\\S]*?TO service_role`));
  }

  // Locking & rollback invariants
  assert.match(sql, /SET search_path = public, pg_temp/);
  assert.match(sql, /FOR UPDATE/);
  assert.match(sql, /EVENT_NOT_OPEN/);
  assert.match(sql, /INVALID_TEAM_SIZE/);
  assert.match(sql, /DUPLICATE_MEMBER_EMAIL/);
  assert.match(sql, /DUPLICATE_REGISTRATION_EMAIL/);
  assert.match(sql, /CAPACITY_FULL/);
  assert.match(sql, /REJECTION_REASON_REQUIRED/);
  assert.match(sql, /DUPLICATE_APPROVED_UTR/);
  assert.match(sql, /ALREADY_APPROVED/);
  assert.match(sql, /INSERT INTO public\.audit_logs/);
});

test("Dev seed.sql uses exclusively placeholder values and is_sample = true", () => {
  const sql = fs.readFileSync(SEED_PATH, "utf8");
  checkBalancedParens(sql, "seed.sql");
  checkBalancedDollarQuotes(sql, "seed.sql");

  assert.match(sql, /\[EVENT_NAME\]/);
  assert.match(sql, /\[COLLEGE_NAME\]/);
  assert.match(sql, /example\.invalid/);
  // Every INSERT in seed.sql explicitly sets is_sample = true (last column of each row tuple)
  assert.doesNotMatch(sql, /,\s*false\s*\)\s*[;,]/i, "seed.sql must never end any inserted row with is_sample = false");
  assert.doesNotMatch(sql, /is_sample\s*=\s*false/i, "seed.sql must never target live rows");

  const configToml = fs.readFileSync(path.resolve(process.cwd(), "supabase", "config.toml"), "utf8");
  assert.match(configToml, /\[db\.seed\][\s\S]*?enabled = false/);
});

test("Local constraint simulator validates partial unique approved UTR allowing resubmissions (remote Supabase NOT tested)", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(`
      CREATE TABLE payment_submissions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        registration_id INTEGER NOT NULL,
        transaction_ref TEXT NOT NULL,
        verification_status TEXT NOT NULL CHECK (verification_status IN ('pending','approved','rejected','flagged')),
        is_sample INTEGER NOT NULL DEFAULT 0
      );
      CREATE UNIQUE INDEX uq_approved_ref
        ON payment_submissions (upper(trim(transaction_ref)))
        WHERE verification_status = 'approved' AND is_sample = 0;
    `);

    // 1. Rejected attempt followed by legitimate resubmission with same ref MUST succeed
    db.prepare(
      "INSERT INTO payment_submissions (registration_id, transaction_ref, verification_status, is_sample) VALUES (1, '421098765432', 'rejected', 0)"
    ).run();
    db.prepare(
      "INSERT INTO payment_submissions (registration_id, transaction_ref, verification_status, is_sample) VALUES (1, '421098765432', 'pending', 0)"
    ).run();

    // 2. Approving the resubmission MUST succeed
    db.prepare(
      "UPDATE payment_submissions SET verification_status = 'approved' WHERE id = 2"
    ).run();

    // 3. Approving the SAME UTR on a second live registration MUST FAIL (partial unique index)
    assert.throws(() => {
      db.prepare(
        "INSERT INTO payment_submissions (registration_id, transaction_ref, verification_status, is_sample) VALUES (2, ' 421098765432 ', 'approved', 0)"
      ).run();
    }, /UNIQUE constraint failed/);

    // 4. Sample record (is_sample = 1) with same UTR MUST remain isolated
    db.prepare(
      "INSERT INTO payment_submissions (registration_id, transaction_ref, verification_status, is_sample) VALUES (99, '421098765432', 'approved', 1)"
    ).run();

    const liveApproved = db
      .prepare("SELECT COUNT(*) as c FROM payment_submissions WHERE verification_status = 'approved' AND is_sample = 0")
      .get().c;
    assert.equal(liveApproved, 1);
  } finally {
    db.close();
  }
});
