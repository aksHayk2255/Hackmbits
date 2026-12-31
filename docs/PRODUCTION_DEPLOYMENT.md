# HACKMBITS 2027 — Production Deployment Guide (Render + Supabase)

This guide covers deploying **HACKMBITS 2027** to **Render** backed by **Supabase** (PostgreSQL, Auth, and private Storage) with **manual Google Pay / UPI payment screenshot verification**.

> **Security rule:** Never commit `.env.local`, service-role keys, API tokens, real participant data, or private payment screenshots to Git.

---

## 1. Production Architecture

| Layer | Service | Notes |
| :--- | :--- | :--- |
| Hosting & SSR | **Render Web Service** (`render.yaml`) | Node.js `>=22`, `next start -H 0.0.0.0` (reads Render `$PORT`) |
| Backend APIs | Next.js 15.5 Route Handlers | Server-side auth, RBAC, CSRF Origin check, and DB rate limiting |
| Database | **Supabase PostgreSQL** | Migrations `0001`–`0007`, RLS on all tables, atomic RPCs |
| Authentication | **Supabase Auth** (Admin) + isolated scrypt session (Participants) | Admin roles resolved strictly from `public.admin_profiles` |
| Private Storage | **Supabase Storage** (`payment-screenshots`) | `public = false`, 5 MiB limit, PNG/JPEG/WEBP, SHA-256 duplicate checks |
| Payments | **Manual Google Pay / UPI** (`₹200`/participant) | Auto-generated or uploaded official GPay QR; **no OCR** |
| Email (Optional) | Resend REST API (`EMAIL_PROVIDER=resend`) | Disabled by default; non-blocking & deduplicated |

---

## 2. Render Deployment Steps

1. Push the approved `main` branch to GitHub (`https://github.com/aksHayk2255/Hackmbits.git`).
2. Open **https://dashboard.render.com** → **New +** → **Blueprint** (or **Web Service**).
3. Connect the `aksHayk2255/Hackmbits` repository (`main` branch).
   - If using **Blueprint**, Render reads [render.yaml](../render.yaml) automatically.
   - If configuring manually:
     - **Runtime:** Node (`NODE_VERSION=22`)
     - **Build Command:** `npm ci && npm run build`
     - **Start Command:** `npm run start`
     - **Health Check Path:** `/api/health`
4. Set every `sync: false` environment variable in **Render Dashboard → Environment**:

| Variable | Required | Value |
| :--- | :---: | :--- |
| `NODE_ENV` | Yes | `production` |
| `DATABASE_PROVIDER` | Yes | `supabase` *(critical — prevents falling back to ephemeral SQLite)* |
| `APP_BASE_URL` | Yes | `https://<your-service>.onrender.com` *(update to `https://hackmbits.in` when custom domain is connected)* |
| `COOKIE_SECURE` | Yes | `true` |
| `TRUST_PROXY` | Yes | `true` |
| `ALLOW_DEV_SEED` | Yes | `false` |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Your publishable (`sb_publishable_...`) or legacy anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | **Server-only** secret (`sb_secret_...`) or legacy service-role key |
| `SUPABASE_STORAGE_BUCKET` | Yes | `payment-screenshots` |
| `MAX_UPLOAD_BYTES` | No | `5242880` (5 MiB) |
| `EMAIL_PROVIDER` | No | `disabled` *(change to `resend` only after configuring `RESEND_API_KEY` + verified `EMAIL_FROM`)* |
| `RESEND_API_KEY` | If email on | **Server-only** Resend API key |
| `EMAIL_FROM` | If email on | `HACKMBITS 2027 <noreply@your-verified-domain>` |

5. Deploy and wait for `GET /api/health` to return `{"status":"ok","provider":"supabase"}`.

> **Note on Render Free Plan:** Free web services spin down after inactivity (~15 min) and wake up in ~30–60s on the first request. All registrations, accounts, and payment screenshots remain **100% persistent** in Supabase.

---

## 3. Custom Domain Setup (`hackmbits.in` / `hackmbits.mbits.ac.in`)

When you're ready to attach your domain:
1. In **Render Dashboard → Settings → Custom Domains**, add `hackmbits.in` (or `hackmbits.mbits.ac.in`).
2. Add the exact `CNAME` / `A` DNS records Render provides at your domain registrar.
3. Wait for Render to issue the automatic **TLS/HTTPS certificate**.
4. Update **`APP_BASE_URL`** in Render Environment to `https://hackmbits.in` (exact match for CSRF Origin checks and email links).
5. Update **Supabase Dashboard → Authentication → URL Configuration → Site URL & Redirect URLs** to `https://hackmbits.in/admin/login`.

---

## 4. Supabase Production Checklist

- [x] Migrations `20261221000001` through `20261230000007` applied in order.
- [ ] **Do NOT** run `supabase/seed.sql` in production.
- [ ] Confirm `payment-screenshots` bucket remains `public = false`, max 5 MiB, PNG/JPEG/WEBP only.
- [ ] Confirm official **UPI ID** (and optional uploaded GPay QR image) in **Admin → Payments → Payment Configuration**.
- [ ] Confirm remaining `[CONTACT_EMAIL]` / social links in **Admin → Settings** before go-live.
- [ ] Verify `/api/admin/auth/setup` returns `{ "setupRequired": false }`.
- [ ] Remove any test teams/registrations before opening public registrations on **5 January 2027**.

---

## 5. Post-Deploy Verification Checklist

1. **Health:** `GET /api/health` returns `200` with `provider: "supabase"`.
2. **Public:** `/` loads with Neon Midnight hero, animated **M**, enhanced wordmark logo, entry preloader, `₹15,000` prize pool, coordinators, rules (clean), and updated FAQs.
3. **Participant:** Signup → Login → Create team (1–4 members, `₹200`/participant calculated server-side) → Payment page shows official QR & UPI ID → Upload screenshot → Shows `PAYMENT SUBMITTED SUCCESSFULLY`.
4. **Admin:** `/admin/login` works → `/admin` shows clean 6-section sidebar & 3×2 KPIs → `/admin/payments` displays private uploaded screenshot → Approve / Request Re-upload / Reject work atomically → `/admin/registrations` Export CSV works.
5. **Security:** Unauthenticated requests to `/api/admin/payments`, `/api/admin/payments/[id]/screenshot`, `/api/admin/registrations`, and `/api/admin/audit` return `401`. HTTPS headers include CSP, HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and `Permissions-Policy`.

---

## 6. Backup, Recovery & Rollback

- **Database:** Enable Daily Backups in **Supabase Dashboard → Database → Backups**. Optional manual dump:
  ```bash
  pg_dump "$DATABASE_URL" --format=custom --no-owner --no-privileges -f backup-$(date +%Y%m%d).dump
  ```
- **Payment Screenshots:** Stored in private Supabase Storage under `events/{event_uuid}/registrations/{registration_uuid}/{submission_uuid}.{ext}` with `screenshot_sha256` integrity hashes.
- **Admin Recovery:** Reset password via Supabase Dashboard → Authentication → Users (last active `super_admin` is protected against deactivation/demotion).
- **Rollback:** Roll back to any previous commit in **Render Dashboard → Events → Rollback**. Never rewrite historical SQL migrations; add forward corrective migrations instead.

---

## 7. Incident Response

1. **Suspected secret leak:** Rotate `SUPABASE_SERVICE_ROLE_KEY` (and `RESEND_API_KEY` if used) immediately in Supabase/Resend and update Render Environment; review `public.audit_logs`.
2. **Suspicious payment activity:** Pause new registrations in **Admin → Settings**, review `public.audit_logs` where `action LIKE 'payment.%'`, and deactivate affected admin accounts in **Admin → Settings → Admin Users**.
3. **Abusive traffic:** Verify `TRUST_PROXY=true` on Render and temporarily pause global registrations if needed.
