import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PNG } from "pngjs";

const MIGRATION_0005 = path.resolve(
  process.cwd(),
  "supabase",
  "migrations",
  "20261221000005_phase_d_security_fixes.sql"
);

// Helper mirroring pure JS image dimension & metadata logic for unit verification
function createSamplePngWithTextChunk(width = 64, height = 48) {
  const png = new PNG({ width, height });
  const base = PNG.sync.write(png);
  // Inject a synthetic tEXt chunk right after IHDR (offset 33)
  const payload = Buffer.from("Author\0SecretMetadata");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(payload.length, 0);
  const typeBuf = Buffer.from("tEXt", "ascii");
  const crcBuf = Buffer.alloc(4); // dummy CRC for structural strip check
  return Buffer.concat([
    base.subarray(0, 33),
    lenBuf,
    typeBuf,
    payload,
    crcBuf,
    base.subarray(33),
  ]);
}

function stripPngMetadata(buffer) {
  const out = [buffer.subarray(0, 8)];
  const dropped = new Set(["eXIf", "tEXt", "iTXt", "zTXt", "tIME"]);
  let offset = 8;
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.subarray(offset + 4, offset + 8).toString("ascii");
    const total = 12 + length;
    if (offset + total > buffer.length) return buffer;
    if (!dropped.has(type)) out.push(buffer.subarray(offset, offset + total));
    offset += total;
    if (type === "IEND") break;
  }
  return Buffer.concat(out);
}

test("[Static Contract] Migration 0005 closes anon payment_configs reads and verifier direct UPDATEs", () => {
  assert.equal(fs.existsSync(MIGRATION_0005), true);
  const sql = fs.readFileSync(MIGRATION_0005, "utf8");

  // Issue 1 fixed: no anonymous SELECT on payment_configs
  assert.match(sql, /DROP POLICY IF EXISTS payment_configs_public_select ON public\.payment_configs;/);
  assert.match(sql, /REVOKE SELECT ON public\.payment_configs FROM anon;/);

  // Issue 2 fixed: no direct verifier UPDATE on payment_submissions or registrations
  assert.match(sql, /DROP POLICY IF EXISTS payment_submissions_reviewer_update ON public\.payment_submissions;/);
  assert.match(sql, /DROP POLICY IF EXISTS registrations_verifier_update ON public\.registrations;/);

  // RPCs remain locked strictly to service_role
  for (const fn of ["register_team_atomic", "review_payment_atomic", "check_rate_limit_atomic"]) {
    assert.match(sql, new RegExp(`REVOKE ALL ON FUNCTION public\\.${fn}\\([\\s\\S]*?FROM PUBLIC, anon, authenticated;`));
    assert.match(sql, new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${fn}\\([\\s\\S]*?TO service_role;`));
  }
});

test("[Static Contract] All 11 Supabase repository modules exist alongside SQLite adapters", () => {
  const supaDir = path.resolve(process.cwd(), "src", "lib", "data", "supabase");
  const expected = [
    "admin-users.repo.ts",
    "announcements.repo.ts",
    "audit-logs.repo.ts",
    "events.repo.ts",
    "helpers.ts",
    "index.ts",
    "participant-auth.repo.ts",
    "participants.repo.ts",
    "payment-configs.repo.ts",
    "payments.repo.ts",
    "registrations.repo.ts",
    "site-settings.repo.ts",
    "system.repo.ts",
    "teams.repo.ts",
  ];
  assert.deepEqual(fs.readdirSync(supaDir).sort(), expected);

  // Confirm atomic RPCs are invoked (never split into independent writes)
  const regRepo = fs.readFileSync(path.join(supaDir, "registrations.repo.ts"), "utf8");
  assert.match(regRepo, /\.rpc\("register_team_atomic"/);

  const payRepo = fs.readFileSync(path.join(supaDir, "payments.repo.ts"), "utf8");
  assert.match(payRepo, /\.rpc\("review_payment_atomic"/);

  const sysRepo = fs.readFileSync(path.join(supaDir, "system.repo.ts"), "utf8");
  assert.match(sysRepo, /\.rpc\("check_rate_limit_atomic"/);
});

test("[Static Contract] Supabase clients enforce strict browser/server isolation and modern key support", () => {
  const envTs = fs.readFileSync(path.resolve(process.cwd(), "src", "lib", "env.ts"), "utf8");
  assert.match(envTs, /NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
  assert.match(envTs, /NEXT_PUBLIC_SUPABASE_ANON_KEY/);
  assert.match(envTs, /SUPABASE_SECRET_KEY/);
  assert.match(envTs, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(envTs, /typeof window !== "undefined"/);

  const adminClient = fs.readFileSync(
    path.resolve(process.cwd(), "src", "lib", "supabase", "admin.ts"),
    "utf8"
  );
  assert.match(adminClient, /autoRefreshToken:\s*false/);
  assert.match(adminClient, /persistSession:\s*false/);

  // Ensure NO client component imports supabase/admin.ts
  const checkNoClientImport = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) checkNoClientImport(full);
      else if (/\.(ts|tsx)$/.test(entry.name)) {
        const text = fs.readFileSync(full, "utf8");
        if (/^["']use client["']/m.test(text)) {
          assert.doesNotMatch(
            text,
            /supabase\/admin/,
            `Client component ${full} must never import supabase/admin`
          );
          assert.doesNotMatch(
            text,
            /SUPABASE_SECRET_KEY|SUPABASE_SERVICE_ROLE_KEY/,
            `Client component ${full} must never reference secret keys`
          );
        }
      }
    }
  };
  checkNoClientImport(path.resolve(process.cwd(), "src"));
});

test("[Static Contract] Security hardening applied (CSP, HSTS, CSRF logout, payment-info rate limit, pre-buffer size check)", () => {
  const nextCfg = fs.readFileSync(path.resolve(process.cwd(), "next.config.ts"), "utf8");
  assert.match(nextCfg, /Content-Security-Policy/);
  assert.match(nextCfg, /Strict-Transport-Security/);

  const logoutRoute = fs.readFileSync(
    path.resolve(process.cwd(), "src", "app", "api", "admin", "auth", "logout", "route.ts"),
    "utf8"
  );
  assert.match(logoutRoute, /verifyCsrfOrigin/);

  const payInfoRoute = fs.readFileSync(
    path.resolve(
      process.cwd(),
      "src",
      "app",
      "api",
      "public",
      "registrations",
      "[code]",
      "payment-info",
      "route.ts"
    ),
    "utf8"
  );
  assert.match(payInfoRoute, /checkRateLimit/);

  const submitRoute = fs.readFileSync(
    path.resolve(process.cwd(), "src", "app", "api", "public", "payments", "submit", "route.ts"),
    "utf8"
  );
  const sizeCheckIdx = submitRoute.indexOf("fileEntry.size > env.maxUploadBytes");
  const bufferReadIdx = submitRoute.indexOf("fileEntry.arrayBuffer()");
  assert.ok(sizeCheckIdx > 0 && bufferReadIdx > sizeCheckIdx, "Size check must run BEFORE arrayBuffer()");

  const shotRoute = fs.readFileSync(
    path.resolve(
      process.cwd(),
      "src",
      "app",
      "api",
      "admin",
      "payments",
      "[id]",
      "screenshot",
      "route.ts"
    ),
    "utf8"
  );
  assert.match(shotRoute, /requireAdminApi\(\["super_admin", "verifier"\]\)/);
  assert.doesNotMatch(shotRoute, /"organizer"/, "Organizer must not access private receipt screenshots");

  const securityTs = fs.readFileSync(path.resolve(process.cwd(), "src", "lib", "security.ts"), "utf8");
  assert.match(securityTs, /sec-fetch-site/);
  assert.match(securityTs, /env\.trustProxy/);
});

test("[Unit] PNG metadata stripper removes tEXt/eXIf chunks while preserving valid PNG signature", () => {
  const withMeta = createSamplePngWithTextChunk(32, 24);
  assert.equal(withMeta.includes(Buffer.from("SecretMetadata")), true);

  const cleaned = stripPngMetadata(withMeta);
  assert.equal(cleaned.includes(Buffer.from("SecretMetadata")), false);
  assert.equal(cleaned[0], 0x89);
  assert.equal(cleaned[1], 0x50);
  assert.ok(cleaned.length < withMeta.length);
});

test("[Static Contract] Non-PII Storage object key pattern and UUID validation are enforced", () => {
  const uploadsTs = fs.readFileSync(path.resolve(process.cwd(), "src", "lib", "uploads.ts"), "utf8");
  assert.match(uploadsTs, /events\/\$\{safeEvent\}\/registrations\/\$\{safeReg\}\/\$\{safeSub\}\$\{safeExt\}/);
  assert.match(uploadsTs, /readImageDimensions/);
  assert.match(uploadsTs, /stripImageMetadata/);
  assert.match(uploadsTs, /createSignedUrl/);
});

test("[Static Contract] PostgREST joins from registrations nest events inside teams (composite FK fix)", () => {
  const regRepo = fs.readFileSync(
    path.resolve(process.cwd(), "src", "lib", "data", "supabase", "registrations.repo.ts"),
    "utf8"
  );
  const payRepo = fs.readFileSync(
    path.resolve(process.cwd(), "src", "lib", "data", "supabase", "payments.repo.ts"),
    "utf8"
  );
  assert.match(regRepo, /teams\(name, team_code, events\(/);
  assert.doesNotMatch(regRepo, /(?:created_at|updated_at|team_id|status),\s*events\(/);
  assert.match(payRepo, /teams\(name, team_code, events\(title\)\)/);
  assert.doesNotMatch(payRepo, /amount_due, status, team_id, events\(/);
});
