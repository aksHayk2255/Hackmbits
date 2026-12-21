# Phase D — Supabase Integration, Authentication & Storage Architecture

## 1. Overview

Phase D integrates **IEDC EventHub** with **Supabase PostgreSQL**, **Supabase Auth (`@supabase/ssr`)**, and **Supabase Private Storage (`payment-screenshots`)** while preserving the existing **SQLite** implementation as the active default (`DATABASE_PROVIDER=sqlite`).

Switching providers requires only environment configuration — zero code changes and zero silent fallback when credentials are missing or a request fails.

## 2. Modern Supabase API Key Support

`src/lib/env.ts` supports both modern and legacy Supabase API key formats:

| Role | Preferred Env Var | Fallback Env Var | Scope |
| --- | --- | --- | --- |
| Project URL | `NEXT_PUBLIC_SUPABASE_URL` | — | Public + Server |
| Publishable / Anon Key | `NEXT_PUBLIC_SUPABASE_ANON_KEY` (`sb_publishable_...`) | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public + Server (RLS-enforced) |
| Secret / Service-Role Key | `SUPABASE_SERVICE_ROLE_KEY` (`sb_secret_...`) | `SUPABASE_SECRET_KEY` | **Server-only** (never browser!) |

Runtime guards prevent `supabaseSecretKey` and `getSupabaseAdminClient()` from ever executing inside browser bundles.

## 3. Supabase Client Architecture (`src/lib/supabase/`)

- [client.ts](file:///c:/Users/aksha/Desktop/hackmbits/src/lib/supabase/client.ts) — Browser client (`createBrowserClient`, publishable key only, RLS-scoped).
- [server.ts](file:///c:/Users/aksha/Desktop/hackmbits/src/lib/supabase/server.ts) — Cookie-aware SSR/API server client (`createServerClient`, publishable key, RLS-scoped).
- [admin.ts](file:///c:/Users/aksha/Desktop/hackmbits/src/lib/supabase/admin.ts) — Server-only privileged client (`autoRefreshToken: false`, `persistSession: false`, `sb_secret_...` / service-role key).
- [middleware.ts](file:///c:/Users/aksha/Desktop/hackmbits/src/lib/supabase/middleware.ts) + [src/middleware.ts](file:///c:/Users/aksha/Desktop/hackmbits/src/middleware.ts) — Refreshes Supabase Auth session cookies on `/admin/:path*` only when `DATABASE_PROVIDER=supabase`. Zero overhead in `sqlite` mode.
- [types.ts](file:///c:/Users/aksha/Desktop/hackmbits/src/lib/supabase/types.ts) — PostgreSQL row types matching migrations `000001`–`000005`.

## 4. Complete Supabase DataLayer (`src/lib/data/supabase/`)

All 11 repository contracts from Phase A are implemented with `EntityId = number | string` (supporting SQLite integer IDs and Supabase UUIDs seamlessly):

- `events`, `announcements`, `teams`, `participants`, `siteSettings`, `auditLogs`, `paymentConfigs`, `adminUsers`
- **Atomic RPC-backed operations** (never split into independent writes):
  - `registrations.registerTeamAtomic` → `public.register_team_atomic(...)`
  - `payments.reviewPaymentAtomic` → `public.review_payment_atomic(...)`
  - `system.checkRateLimit` → `public.check_rate_limit_atomic(...)`

## 5. Authentication Migration Strategy

- `getCurrentAdmin()` validates JWTs via `supabase.auth.getUser()` (server-verified — never trusts `getSession()` or `user_metadata`), then resolves `role` and `active` strictly from `public.admin_profiles` via `auth_user_id`.
- Existing SQLite `scrypt` password hashes are **not** compatible with Supabase Auth bcrypt storage.
- Use [scripts/migrate-admins-to-supabase.mjs](file:///c:/Users/aksha/Desktop/hackmbits/scripts/migrate-admins-to-supabase.mjs) (dry-run by default; `--apply` invites active admins via `inviteUserByEmail()`, preserves roles, clears transitional `password_hash`, and leaves SQLite untouched).
- New password reset endpoint: `POST /api/admin/auth/reset-password` (rate-limited, non-enumerating generic response).
- `admin_sessions` remains intact as a transitional table until Phase E cutover is verified.

## 6. Private Storage & OCR Pipeline

- Bucket: **`payment-screenshots`** (`public = false`, max `5 MiB`, `image/png`, `image/jpeg`, `image/webp`).
- Non-PII object key format:
  `events/{event_id}/registrations/{registration_id}/{submission_uuid}.{ext}`
- Upload validation order in [src/lib/uploads.ts](file:///c:/Users/aksha/Desktop/hackmbits/src/lib/uploads.ts):
  1. Pre-buffer `file.size` check (rejects `> 5 MiB` with `413` before calling `arrayBuffer()`).
  2. Magic-byte MIME verification (`PNG` / `JPEG` / `WEBP`).
  3. Pure-JS image dimension parsing & cap (`max 6000x6000`, `max 25M pixels`).
  4. SHA-256 hash computed on original bytes (preserves exact duplicate screenshot detection).
  5. Pure-JS metadata stripping (`eXIf`, `tEXt`, `iTXt`, `zTXt`, `tIME` in PNG; `APP1`–`APP15` & `COM` in JPEG).
  6. Upload to private bucket (or local `UPLOAD_DIR` in `sqlite` mode).
  7. Rollback cleanup via `deleteStoredPaymentScreenshot()` if DB persistence fails.
- Retrieval: Authenticated `/api/admin/payments/[id]/screenshot` (`super_admin` and `verifier` ONLY; `Cache-Control: private, no-store`). Optional `createShortLivedScreenshotSignedUrl(key, 60)` helper provided (never permanent public URLs).
- OCR: `tesseract.js` extracts receipt text for **manual organizer review only** — never auto-approves payments.

## 7. Security Hardening Summary (Phase D + Migration `000005`)

- [20261221000005_phase_d_security_fixes.sql](file:///c:/Users/aksha/Desktop/hackmbits/supabase/migrations/20261221000005_phase_d_security_fixes.sql):
  - Revoked direct anonymous `SELECT` on `public.payment_configs` (prevents PostgREST exposure of bank account numbers/IFSC).
  - Removed direct verifier `UPDATE` policies on `public.payment_submissions` and `public.registrations` (all reviews flow strictly through `review_payment_atomic`).
- **Headers** ([next.config.ts](file:///c:/Users/aksha/Desktop/hackmbits/next.config.ts)): Added Content Security Policy (CSP) and production HSTS (`Strict-Transport-Security`).
- **CSRF** ([src/lib/security.ts](file:///c:/Users/aksha/Desktop/hackmbits/src/lib/security.ts)): Added `Sec-Fetch-Site: cross-site` rejection, strict `Origin` matching, optional `STRICT_CSRF_REQUIRE_ORIGIN=true`, and added CSRF check to `POST /api/admin/auth/logout`.
- **Rate limiting**: Added rate limiting to `GET /api/public/registrations/[code]/payment-info` and `POST /api/admin/auth/reset-password`.
- **Proxy IP safety**: `getClientIp()` only trusts `x-forwarded-for` / `cf-connecting-ip` when `TRUST_PROXY=true`.
- **Public payment info filtering**: Omits internal config IDs and unconfigured/placeholder bank fields.

## 8. Rollback to SQLite

Set `DATABASE_PROVIDER=sqlite` in `.env.local` (or hosting env) and restart the server. All local SQLite records (`data/eventhub.db`) and local screenshots (`storage/uploads/payments/`) remain untouched.
