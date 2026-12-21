# Supabase PostgreSQL & Security Setup Guide (Phases B, C & D)

> **Status**: PostgreSQL migrations (`000001`–`000005`), RLS policies, private `payment-screenshots` Storage bucket, Supabase DataLayer adapters, Supabase Auth (`@supabase/ssr`), and Storage integration are all implemented. The active provider remains `DATABASE_PROVIDER=sqlite` until you explicitly switch after applying migrations and completing Phase E data migration.

## 1. Environment Variables (`.env.local`)

Supports both modern (`sb_publishable_...` / `sb_secret_...`) and legacy JWT Supabase keys:

```env
# Keep "sqlite" until migrations, Auth users, and Phase E data migration are complete
DATABASE_PROVIDER=sqlite

NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_...
# (Alternative name supported: NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)

# SERVER-ONLY — NEVER prefix with NEXT_PUBLIC_ or commit to Git
SUPABASE_SERVICE_ROLE_KEY=sb_secret_...
# (Alternative name supported: SUPABASE_SECRET_KEY)

SUPABASE_STORAGE_BUCKET=payment-screenshots
APP_BASE_URL=http://localhost:3000
TRUST_PROXY=false
```

## 2. Apply Migrations (Order Matters)

Run sequentially via `supabase db push` or **Dashboard → SQL Editor**:

1. [20261221000001_initial_schema.sql](file:///c:/Users/aksha/Desktop/hackmbits/supabase/migrations/20261221000001_initial_schema.sql)
2. [20261221000002_integrity_constraints_and_indexes.sql](file:///c:/Users/aksha/Desktop/hackmbits/supabase/migrations/20261221000002_integrity_constraints_and_indexes.sql)
3. [20261221000003_atomic_rpc_functions.sql](file:///c:/Users/aksha/Desktop/hackmbits/supabase/migrations/20261221000003_atomic_rpc_functions.sql)
4. [20261221000004_rls_and_private_storage.sql](file:///c:/Users/aksha/Desktop/hackmbits/supabase/migrations/20261221000004_rls_and_private_storage.sql)
5. [20261221000005_phase_d_security_fixes.sql](file:///c:/Users/aksha/Desktop/hackmbits/supabase/migrations/20261221000005_phase_d_security_fixes.sql) *(closes direct anon `payment_configs` reads & direct verifier `UPDATE` policies)*

## 3. Supabase Auth Configuration

1. In **Dashboard → Authentication → URL Configuration**, add your `APP_BASE_URL` (e.g., `http://localhost:3000` and production HTTPS URL) and redirect URL `<APP_BASE_URL>/admin/login`.
2. In **Authentication → Providers → Email**, keep email/password enabled. Consider disabling open public signups since admins are provisioned via `/admin/setup`, Admin Dashboard → Users, or `scripts/migrate-admins-to-supabase.mjs`.

## 4. Create or Migrate Administrator Accounts

- **Fresh deployment**: Switch `DATABASE_PROVIDER=supabase`, visit `/admin/setup`, and create the first `super_admin` (creates Supabase Auth user + linked `admin_profiles` row atomically).
- **Existing SQLite admins**: Preview with dry-run first:
  ```bash
  node scripts/migrate-admins-to-supabase.mjs
  # When ready to invite active non-placeholder admins:
  node scripts/migrate-admins-to-supabase.mjs --apply
  ```
  Existing `scrypt` password hashes are **not** migrated; each admin receives a secure invite link to set a new password.

## 5. Verify Schema, RLS, Storage & RPCs

```sql
-- 1. Confirm RLS is enabled on ALL 12 public tables
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

-- 2. Confirm anon CANNOT read payment_configs or PII tables
SELECT table_name, has_table_privilege('anon', 'public.' || table_name, 'SELECT') AS anon_select
FROM (VALUES
  ('payment_configs'), ('participants'), ('teams'),
  ('registrations'), ('payment_submissions'), ('admin_profiles'),
  ('admin_sessions'), ('audit_logs'), ('rate_limits')
) AS t(table_name);

-- 3. Confirm RPCs are restricted to service_role only
SELECT p.proname,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec,
       has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_exec
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('register_team_atomic', 'review_payment_atomic', 'check_rate_limit_atomic');

-- 4. Confirm private storage bucket
SELECT id, public, file_size_limit, allowed_mime_types
FROM storage.buckets
WHERE id = 'payment-screenshots';
```

## 6. Switching Providers & Rollback

- **Switch to Supabase**: Set `DATABASE_PROVIDER=supabase` in `.env.local` (after Phase E migrates any live SQLite data/screenshots) and restart the server. Check `/api/health` → `"provider": "supabase"`.
- **Rollback to SQLite**: Set `DATABASE_PROVIDER=sqlite` and restart the server. Check `/api/health` → `"provider": "sqlite"`. Local SQLite files and screenshots remain untouched.

## 7. Troubleshooting

- **`Supabase public/server configuration missing`**: Confirm `.env.local` defines `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.
- **`Account is not authorized or has been deactivated`**: Verify the user's UUID in `auth.users` matches `public.admin_profiles.auth_user_id` and `active = true`.
- **Migration `000005` check**: Confirm `payment_configs_public_select`, `payment_submissions_reviewer_update`, and `registrations_verifier_update` do not appear in `pg_policies`.
