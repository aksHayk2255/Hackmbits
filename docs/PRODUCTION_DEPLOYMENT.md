# IEDC EventHub — Production Deployment & Operations Guide

This guide covers deploying **IEDC EventHub** in production using **Next.js 15 App Router**, **Supabase** (PostgreSQL, Auth, private Storage), **Tesseract.js OCR**, and optional **Resend** email notifications.

> **Security rule:** Never commit `.env.local`, service-role keys, SMTP/API tokens, real bank details, or real participant data to Git.

---

## 1. Architecture Overview

| Layer | Technology | Notes |
| :--- | :--- | :--- |
| Frontend & SSR | Next.js 15.5 (`react` 19, Tailwind v4) | Dynamic App Router (`force-dynamic` on live pages) |
| Backend APIs | Next.js Route Handlers (Node.js runtime) | Independent server-side auth & RBAC on every route |
| Database | Supabase PostgreSQL | 12 RLS-protected tables + 3 atomic `SECURITY DEFINER` RPCs |
| Authentication | Supabase Auth (`@supabase/ssr`) | Roles resolved strictly from `public.admin_profiles` |
| Private Storage | Supabase Storage (`payment-screenshots`) | `public = false`, 5 MiB limit, PNG/JPEG/WEBP, short-lived signed URLs |
| OCR | Tesseract.js (`eng.traineddata`) | Assists manual review only — **never auto-approves payments** |
| Email | Resend REST API (`EMAIL_PROVIDER=resend`) | Optional, non-blocking, deduplicated; disabled by default |

---

## 2. Hosting Platform Setup (Vercel or Compatible Node Host)

1. Connect the repository to Vercel (or a Node.js 22/24 server host).
2. Configure **all** required environment variables from [.env.example](../.env.example):
   - `NODE_ENV=production`
   - `APP_BASE_URL=https://your-production-domain.example`
   - `DATABASE_PROVIDER=supabase`
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`)
   - `SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_SECRET_KEY`) — **server-only**
   - `SUPABASE_STORAGE_BUCKET=payment-screenshots`
   - `COOKIE_SECURE=true` (also enabled automatically in production over HTTPS)
   - `TRUST_PROXY=true` (on Vercel / Cloudflare / trusted reverse proxies)
   - `OCR_ENABLED=true`, `MAX_UPLOAD_BYTES=5242880`
   - `EMAIL_PROVIDER=disabled` (switch to `resend` only after setting `RESEND_API_KEY` and verified `EMAIL_FROM`)
3. **Build & Start commands:**
   - Build: `npm run build`
   - Start (Node hosts): `npm run start`
4. **OCR Runtime Note:** On serverless platforms, `storage/tessdata/eng.traineddata` must either be bundled into deployment artifacts or writable under `/tmp` with outbound HTTPS allowed on cold start to fetch the traineddata file. For high-volume events with strict cold-start budgets, run on a persistent Node.js container/VPS with `storage/tessdata/eng.traineddata` mounted.
5. **Health Check:** Point uptime monitoring at `GET /api/health` — confirms `status: "ok"` and active `provider: "supabase"`.

---

## 3. Supabase Production Checklist

- [ ] Migrations `20261221000001` through `20261221000005` applied in exact order.
- [ ] **Do NOT** run `supabase/seed.sql` in production.
- [ ] RLS enabled on all 12 `public` tables (`site_settings`, `events`, `announcements`, `admin_profiles`, `admin_sessions`, `teams`, `participants`, `registrations`, `payment_configs`, `payment_submissions`, `audit_logs`, `rate_limits`).
- [ ] Bucket `payment-screenshots` has `public = false`, `file_size_limit = 5242880`, allowed MIME types `image/png`, `image/jpeg`, `image/webp`.
- [ ] First real `super_admin` linked via `node scripts/link-super-admin.mjs --auth-user-id <uuid>`.
- [ ] Supabase Auth Site URL & Redirect URLs updated to `https://your-production-domain.example/admin/login`.
- [ ] All `[PLACEHOLDER]` tokens resolved in **Admin Dashboard → Settings** and **Events**.
- [ ] Dummy payment configuration (`is_dummy = true`) replaced with official UPI/bank configuration before opening public registrations.

---

## 4. Security Verification Before Go-Live

1. Confirm `GET /api/admin/auth/setup` returns `{ "setupRequired": false }`.
2. Confirm anonymous requests to `GET /api/admin/payments`, `GET /api/admin/registrations`, and `GET /api/admin/audit` return `401`.
3. Confirm `organizer` cannot access `GET /api/admin/users` or `GET /api/admin/payments/[id]/screenshot` (`403`).
4. Confirm `verifier` cannot modify events or admin accounts (`403`).
5. Confirm response headers include `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and `Cross-Origin-Opener-Policy`.
6. Run `npm test && npm run typecheck && npm run build`.

---

## 5. Backup & Recovery Procedures

### Database Backup (Supabase PostgreSQL)
- Enable **Daily Backups / Point-in-Time Recovery (PITR)** in **Supabase Dashboard → Database → Backups**.
- Before major schema changes or event launches, take a manual logical export:
  ```bash
  pg_dump "$DATABASE_URL" --format=custom --no-owner --no-privileges -f backup-$(date +%Y%m%d).dump
  ```
- Existing SQLite pre-cutover backup is preserved inside `backups/phase-e-*/`.

### Screenshot Storage Recovery
- Payment screenshots live under private keys: `events/{event_uuid}/registrations/{registration_uuid}/{submission_uuid}.{ext}`.
- Periodically mirror the `payment-screenshots` bucket to encrypted offline/secondary object storage using a server-only service job. Never mirror into a public bucket.
- Each submission stores `screenshot_sha256`, allowing integrity verification after restore.

### Administrator Account Recovery
1. If a `super_admin` is locked out, issue a password reset in **Supabase Dashboard → Authentication → Users**.
2. Verify the linked row in `public.admin_profiles` has `active = true` and `role = 'super_admin'`.
3. The application blocks deactivating or demoting the **last active `super_admin`** through the Admin API.
4. If an Auth user was accidentally deleted, create/invite a new Auth user and link it using `node scripts/link-super-admin.mjs --auth-user-id <new-uuid>`.

### Rollback Procedure
- **Application rollback:** Redeploy the previous known-good commit/build in your hosting provider.
- **Database schema:** Never rewrite historical migrations; apply forward corrective migrations (`20261221000006_*.sql`, etc.).
- **Emergency offline SQLite rollback (pre-live only):** Set `DATABASE_PROVIDER=sqlite` and restart — original `data/eventhub.db` and `backups/phase-e-*/` remain untouched.

---

## 6. Incident Response Quick Guide

1. **Suspected secret leak:** Rotate `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, and any affected admin passwords immediately; redeploy with updated secrets; review `public.audit_logs`.
2. **Suspicious payment approvals:** Query `public.audit_logs` where `action LIKE 'payment.%'`, pause registrations (`registration_enabled_globally = false` in Admin Settings), deactivate affected admin account in **Admin → Users** (immediately bans Auth user and invalidates access), and audit bank statements against UTR references.
3. **Abusive traffic / registration spam:** Lower rate limits, pause global registrations temporarily, verify `TRUST_PROXY=true` matches hosting proxy headers.
