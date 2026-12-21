# IEDC EventHub (Template-First Edition)

A reusable, full-stack hackathon and event management website template built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **SQLite (`node:sqlite`)**, and **`tesseract.js`** OCR.

> **Template-First Guarantee**: No real college, IEDC, hackathon, date, fee, UPI ID, bank account, sponsor, prize amount, or rule is hardcoded anywhere in this repository. All public content is loaded dynamically from the database and managed via the Administrator Dashboard.

---

## Core Capabilities

- **Dynamic Public Website**: Hero, key info strip, announcements, events catalog & detail pages, schedule, prizes, rules, sponsors, FAQs, and contact footer — 100% database-driven with highlighted `[PLACEHOLDER]` indicators while in Template Mode.
- **Team Registration Workflow**: Enforces per-event team size limits (`team_size_min..max`), unique participant emails per event, capacity caps, atomic DB transactions, and zero-fee instant confirmation.
- **Manual Payment Submission & Verification**:
  - Configurable UPI ID, bank transfer details, and live UPI QR code generation (`qrcode`).
  - Explicitly badged **DUMMY / DEVELOPMENT CONFIG** banner during template development.
  - Private screenshot uploads stored **outside `public/`** with magic-byte PNG/JPEG/WEBP validation and SHA-256 duplicate-reuse detection.
  - **Functional OCR Engine (`tesseract.js`)** extracting UTR/transaction reference, amount, UPI ID, date, and payment status keywords with automated match scoring (`0–100`) and risk flags (`DUPLICATE_UTR`, `DUPLICATE_SCREENSHOT`, `AMOUNT_MISMATCH`, `FAILURE_KEYWORD_DETECTED`, etc.).
- **Administrator Dashboard (`/admin`)**:
  - One-time initial super admin setup (`/admin/setup`) — zero hardcoded production credentials.
  - Role-Based Access Control (`super_admin`, `organizer`, `verifier`).
  - **Template Readiness Checklist** scanning all settings, events, and payment configs for unresolved `[PLACEHOLDER]` tokens.
  - Side-by-side OCR screenshot verification queue (private image stream, Re-run OCR, raw text inspector, approve/flag/reject with audit logging).
  - Events CRUD with structured editors for rules, schedule, prizes, and sponsors.
  - Safe CSV export (formula-injection protected).
  - Isolated **Sample vs Live** data manager (`is_sample = 1` records can be cleared in one click).

---

## Quick Start (Development)

```bash
# 1. Install dependencies
npm install

# 2. Configure environment (optional — defaults work out of the box)
cp .env.example .env.local

# 3. Initialize clean placeholder database (zero fake events/users)
npm run db:init

# 4. (Optional) Seed clearly labeled sample dev data & sample receipts
npm run seed:dev

# 5. Start development server
npm run dev
```

Visit:
- Public site: `http://localhost:3000`
- Admin dashboard: `http://localhost:3000/admin` (redirects to `/admin/setup` if no admin exists yet)

### Sample Receipt Generator & OCR Testing

```bash
# Generate watermarked [SAMPLE TEST RECEIPT] PNGs in storage/sample-receipts/
npm run receipts:generate

# Run automated unit & integration tests
npm test
```

### Clearing Sample Development Data

```bash
npm run seed:clear-dev
```

Or click **Clear All Sample Data** inside **Admin Dashboard → Template & Data**. Live records, edited site settings, and admin accounts are preserved.

---

## Production Deployment

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the complete go-live checklist, environment variables, security hardening, and PostgreSQL migration notes.
