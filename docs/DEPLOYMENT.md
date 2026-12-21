# Production Deployment & Template Transition Guide

This guide walks through transitioning **IEDC EventHub** from Template Mode to a live event deployment **without modifying source code**.

## 1. Environment Variables

Configure these in your hosting environment (never commit `.env.local`):

| Variable | Recommended Production Value | Purpose |
| --- | --- | --- |
| `NODE_ENV` | `production` | Enables production optimizations and blocks `seed:dev`. |
| `APP_BASE_URL` | `https://your-event-domain.edu` | Used for CSRF Origin verification. |
| `DATABASE_PATH` | `/var/lib/eventhub/eventhub.db` | Persistent volume path for SQLite database. |
| `UPLOAD_DIR` | `/var/lib/eventhub/uploads/payments` | Persistent private directory outside `public/`. |
| `TESSDATA_DIR` | `/var/lib/eventhub/tessdata` | Pre-cached `eng.traineddata` for fast offline OCR. |
| `COOKIE_SECURE` | `true` | Marks admin session cookies `Secure` (requires HTTPS). |
| `ALLOW_DEV_SEED` | `false` | Safety lock preventing sample seeding in production. |

## 2. Create First Super Admin

Either visit `/admin/setup` immediately after starting the app with a clean DB, or run:

```bash
ADMIN_EMAIL=organizer@yourcollege.edu \
ADMIN_PASSWORD='UseAStrongUniquePassword!' \
ADMIN_NAME="Event Chair" \
ADMIN_ROLE=super_admin \
npm run admin:create
```

## 3. Replace All Template Placeholders via Admin Dashboard

1. Open **Admin → Site Settings** and replace every `[PLACEHOLDER]` across Identity, Event Summary, Contact, and Appearance tabs.
2. Open **Admin → Events** and create/publish your actual event(s), rules, schedule, prizes, sponsors, fees, and team size limits.
3. Open **Admin → Payments & OCR → Payment Configuration & QR**:
   - Enter official UPI ID, payee name, and/or bank transfer details.
   - Verify the generated QR code with a test scan (without sending money).
   - Uncheck **Mark as Dummy / Test Config**.
4. Open **Admin → Template & Data**:
   - Verify `0` unresolved placeholder tokens remain.
   - Click **Clear All Sample Data** if dev seed data was previously loaded.
5. Set **Template Mode Banner** to `Disabled` in **Admin → Site Settings → Template & Mode**.

## 4. Security Verification Checklist

- [ ] App served exclusively over HTTPS with `COOKIE_SECURE=true`.
- [ ] `UPLOAD_DIR` is **not** inside `public/` and not directly served by Nginx/CDN.
- [ ] `data/` and `storage/uploads/` are backed up regularly.
- [ ] All sample dev admin accounts (`admin.sample@example.invalid`) are deleted or disabled.
- [ ] `npm run build` succeeds cleanly with zero TypeScript errors.
- [ ] `/api/health` returns `{"status":"ok"}`.

## 5. Scaling to PostgreSQL (Optional)

All database queries are isolated behind `src/lib/db/connection.ts` and `src/lib/repositories.ts`. To migrate a high-traffic deployment from SQLite to PostgreSQL:
1. Replace `node:sqlite` in `src/lib/db/connection.ts` with a `pg` connection pool adapter.
2. Convert SQLite syntax (`AUTOINCREMENT`, `datetime('now')`, `INSERT OR IGNORE`) to PostgreSQL equivalents (`SERIAL`/`GENERATED ALWAYS AS IDENTITY`, `NOW()`, `ON CONFLICT DO NOTHING`).
3. Swap `UPLOAD_DIR` writes in `src/lib/uploads.ts` to private S3/R2/GCS object storage with pre-signed short-lived admin read URLs.
