import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { bootstrapDatabase, hashPassword } from "./_db-helper.mjs";
import { generateAllSampleReceipts } from "./generate-sample-receipts.mjs";

if (
  process.env.NODE_ENV === "production" &&
  process.env.ALLOW_DEV_SEED !== "FORCE_DEV_SEED_IN_PROD"
) {
  console.error("[seed:dev] Refusing to seed development sample data when NODE_ENV=production.");
  console.error("Set ALLOW_DEV_SEED=FORCE_DEV_SEED_IN_PROD only if you intentionally need sample data.");
  process.exit(1);
}

const db = bootstrapDatabase();
const uploadDir = path.isAbsolute(process.env.UPLOAD_DIR || "")
  ? process.env.UPLOAD_DIR
  : path.resolve(process.cwd(), process.env.UPLOAD_DIR || "./storage/uploads/payments");
fs.mkdirSync(uploadDir, { recursive: true });

// Generate watermarked test receipts and copy into private upload store for sample submissions
const receipts = generateAllSampleReceipts();
const copyReceiptToUploads = (receipt) => {
  const filename = `sample-${receipt.filename}`;
  const dest = path.join(uploadDir, filename);
  const buf = fs.readFileSync(receipt.path);
  fs.writeFileSync(dest, buf);
  return {
    filename,
    size: buf.length,
    sha256: crypto.createHash("sha256").update(buf).digest("hex"),
  };
};

// Clear previous sample records first so seed:dev is idempotent
db.exec("BEGIN IMMEDIATE");
try {
  db.prepare("DELETE FROM payment_submissions WHERE is_sample = 1").run();
  db.prepare("DELETE FROM registrations WHERE is_sample = 1").run();
  db.prepare("DELETE FROM participants WHERE is_sample = 1").run();
  db.prepare("DELETE FROM teams WHERE is_sample = 1").run();
  db.prepare("DELETE FROM announcements WHERE is_sample = 1").run();
  db.prepare("DELETE FROM events WHERE is_sample = 1").run();

  // Sample Event 1: Paid hackathon template record
  const ev1 = db
    .prepare(`
      INSERT INTO events (
        slug, title, tagline, description, category, status, date_label, venue, mode,
        team_size_min, team_size_max, team_size_label, registration_fee, registration_fee_label,
        max_teams, registration_open, rules_json, schedule_json, prizes_json, sponsors_json,
        tracks_json, faqs_json, is_featured, is_sample
      ) VALUES (?, ?, ?, ?, ?, 'published', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, 1, 1)
    `)
    .run(
      "sample-flagship-hackathon",
      "[EVENT_NAME] — Sample Flagship Track",
      "[EVENT_TAGLINE] (Sample Development Record)",
      "This is a clearly labeled sample event record created by `npm run seed:dev`. Replace all placeholder tokens or delete sample records from Admin Dashboard -> Template & Data before launching your live event.",
      "Hackathon",
      "[EVENT_DATE]",
      "[EVENT_VENUE]",
      "Offline",
      2,
      4,
      "2–4 members (Sample)",
      500,
      "INR 500 (Sample Dummy Fee)",
      60,
      JSON.stringify([
        { title: "[RULE_TITLE_1]", description: "Replace with your official eligibility or participation rule." },
        { title: "[RULE_TITLE_2]", description: "Replace with your submission, originality, and code-of-conduct policy." },
      ]),
      JSON.stringify([
        { day: "Day 1", time: "[TIME_SLOT_1]", title: "Check-in & Inauguration", description: "Placeholder schedule entry.", location: "[EVENT_VENUE]" },
        { day: "Day 1", time: "[TIME_SLOT_2]", title: "Build Sprint Begins", description: "Placeholder schedule entry.", location: "[HALL_NAME]" },
        { day: "Day 2", time: "[TIME_SLOT_3]", title: "Demos & Closing Ceremony", description: "Placeholder schedule entry.", location: "[EVENT_VENUE]" },
      ]),
      JSON.stringify([
        { rank: "1st Place", title: "Winner", amount: "[PRIZE_1ST]", description: "Configure actual prize details in Admin Dashboard." },
        { rank: "2nd Place", title: "First Runner-Up", amount: "[PRIZE_2ND]", description: "Configure actual prize details in Admin Dashboard." },
        { rank: "3rd Place", title: "Second Runner-Up", amount: "[PRIZE_3RD]", description: "Configure actual prize details in Admin Dashboard." },
      ]),
      JSON.stringify([
        { name: "[SPONSOR_NAME_1]", tier: "Title Partner" },
        { name: "[SPONSOR_NAME_2]", tier: "Community Partner" },
      ]),
      JSON.stringify([
        { name: "[TRACK_NAME_1]", description: "Replace with your real problem theme or innovation domain." },
        { name: "[TRACK_NAME_2]", description: "Replace with your real problem theme or innovation domain." },
      ]),
      JSON.stringify([
        { question: "How do I replace these sample details?", answer: "Sign in to the Admin Dashboard and update Settings, Events, and Payment Configuration." },
        { question: "How do teams submit payments?", answer: "After team registration, upload the transaction screenshot and reference ID on the payment page for organizer verification." },
      ])
    );

  // Sample Event 2: Free workshop template record
  const ev2 = db
    .prepare(`
      INSERT INTO events (
        slug, title, tagline, description, category, status, date_label, venue, mode,
        team_size_min, team_size_max, team_size_label, registration_fee, registration_fee_label,
        max_teams, registration_open, rules_json, schedule_json, prizes_json, sponsors_json,
        tracks_json, faqs_json, is_featured, is_sample
      ) VALUES (?, ?, ?, ?, ?, 'published', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, '[]', '[]', '[]', '[]', '[]', '[]', 0, 1)
    `)
    .run(
      "sample-ideation-workshop",
      "[SAMPLE_WORKSHOP_NAME]",
      "Sample free-registration side event",
      "Sample development event demonstrating zero-fee registration flow (skips manual payment upload and immediately confirms registration status).",
      "Workshop",
      "[EVENT_DATE]",
      "[EVENT_VENUE]",
      "Hybrid",
      1,
      2,
      "1–2 members (Sample)",
      0,
      "Free (Sample)",
      40
    );

  const event1Id = Number(ev1.lastInsertRowid);
  const event2Id = Number(ev2.lastInsertRowid);

  // Sample Announcements
  const insertAnn = db.prepare(`
    INSERT INTO announcements (event_id, title, body, priority, published, pinned, is_sample)
    VALUES (?, ?, ?, ?, 1, ?, 1)
  `);
  insertAnn.run(
    null,
    "[SAMPLE] Template Mode Active — Configure Event Details",
    "All event names, dates, fees, and payment details shown here are development placeholders. Open Admin Dashboard -> Template Readiness to complete deployment setup.",
    "important",
    1
  );
  insertAnn.run(
    event1Id,
    "[SAMPLE] Manual Payment Verification Enabled",
    "Development payment submissions use dummy configuration only. Test OCR verification using the watermarked sample receipts generated in storage/sample-receipts/.",
    "info",
    0
  );
  insertAnn.run(
    event2Id,
    "[SAMPLE] Free Registration Flow Available",
    "Use the sample workshop event to verify zero-fee registrations without payment upload steps.",
    "info",
    0
  );

  // Ensure default payment config ID exists
  const payCfg = db.prepare("SELECT id FROM payment_configs ORDER BY active DESC, id ASC LIMIT 1").get();
  const payCfgId = payCfg ? payCfg.id : null;

  // Sample Team 1 (Pending verification with valid matching OCR receipt)
  const t1 = db
    .prepare("INSERT INTO teams (event_id, team_code, name, institution, track, is_sample) VALUES (?, ?, ?, ?, ?, 1)")
    .run(event1Id, "TMP-S101", "Sample Team Alpha", "[COLLEGE_NAME]", "[TRACK_NAME_1]");
  const t1Id = Number(t1.lastInsertRowid);
  db.prepare(
    "INSERT INTO participants (team_id, event_id, full_name, email, phone, institution, department, year_of_study, role, is_sample) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)"
  ).run(t1Id, event1Id, "Sample Leader One", "leader.alpha@example.invalid", "9000000001", "[COLLEGE_NAME]", "Department Placeholder", "Year 3", "leader");
  db.prepare(
    "INSERT INTO participants (team_id, event_id, full_name, email, phone, institution, department, year_of_study, role, is_sample) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)"
  ).run(t1Id, event1Id, "Sample Member Two", "member.alpha@example.invalid", "9000000002", "[COLLEGE_NAME]", "Department Placeholder", "Year 3", "member");

  const r1 = db
    .prepare("INSERT INTO registrations (registration_code, event_id, team_id, status, amount_due, payment_required, notes, is_sample) VALUES (?, ?, ?, 'payment_submitted', 500, 1, 'Sample seed registration awaiting manual verification.', 1)")
    .run("EVT-SMP101", event1Id, t1Id);
  const f1 = copyReceiptToUploads(receipts[0]);
  db.prepare(`
    INSERT INTO payment_submissions (
      registration_id, payment_config_id, method, transaction_ref, amount_claimed, payer_name, paid_at_label,
      screenshot_path, screenshot_mime, screenshot_size, screenshot_sha256,
      ocr_status, ocr_raw_text, ocr_extracted_ref, ocr_extracted_amount, ocr_extracted_upi, ocr_extracted_date,
      ocr_confidence, ocr_match_score, ocr_flags_json, verification_status, admin_notes, is_sample
    ) VALUES (?, ?, 'upi', '421098765432', 500, 'Sample Participant 01', '15 Mar 2026 10:42 AM',
      ?, 'image/png', ?, ?,
      'completed', 'SAMPLE TEST RECEIPT\nPAYMENT SUCCESSFUL\nAMOUNT: INR 500.00\nUTR: 421098765432\nTO: demo.eventhub@dummybank',
      '421098765432', 500, 'demo.eventhub@dummybank', '15 Mar 2026 10:42 AM',
      92, 90, ?, 'pending', 'Seeded sample valid receipt — click Re-run OCR to test live Tesseract.', 1)
  `).run(
    Number(r1.lastInsertRowid),
    payCfgId,
    f1.filename,
    f1.size,
    f1.sha256,
    JSON.stringify([
      { code: "CLAIMED_AMOUNT_OK", severity: "ok", message: "Claimed amount matches registration fee." },
      { code: "EXACT_REF_MATCH", severity: "ok", message: "OCR extracted transaction reference exactly matches claimed reference." },
      { code: "AMOUNT_MATCH", severity: "ok", message: "OCR detected matching amount (500)." },
      { code: "SUCCESS_KEYWORD_DETECTED", severity: "ok", message: "Receipt text confirms a successful payment state." },
    ])
  );

  // Sample Team 2 (Flagged: amount mismatch)
  const t2 = db
    .prepare("INSERT INTO teams (event_id, team_code, name, institution, track, is_sample) VALUES (?, ?, ?, ?, ?, 1)")
    .run(event1Id, "TMP-S102", "Sample Team Beta", "[COLLEGE_NAME]", "[TRACK_NAME_2]");
  const t2Id = Number(t2.lastInsertRowid);
  db.prepare(
    "INSERT INTO participants (team_id, event_id, full_name, email, phone, institution, department, year_of_study, role, is_sample) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)"
  ).run(t2Id, event1Id, "Sample Leader Two", "leader.beta@example.invalid", "9000000003", "[COLLEGE_NAME]", "Department Placeholder", "Year 2", "leader");
  db.prepare(
    "INSERT INTO participants (team_id, event_id, full_name, email, phone, institution, department, year_of_study, role, is_sample) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)"
  ).run(t2Id, event1Id, "Sample Member Three", "member.beta@example.invalid", "9000000004", "[COLLEGE_NAME]", "Department Placeholder", "Year 2", "member");

  const r2 = db
    .prepare("INSERT INTO registrations (registration_code, event_id, team_id, status, amount_due, payment_required, notes, is_sample) VALUES (?, ?, ?, 'payment_submitted', 500, 1, 'Sample seed registration flagged for amount mismatch.', 1)")
    .run("EVT-SMP102", event1Id, t2Id);
  const f2 = copyReceiptToUploads(receipts[1]);
  db.prepare(`
    INSERT INTO payment_submissions (
      registration_id, payment_config_id, method, transaction_ref, amount_claimed, payer_name, paid_at_label,
      screenshot_path, screenshot_mime, screenshot_size, screenshot_sha256,
      ocr_status, ocr_raw_text, ocr_extracted_ref, ocr_extracted_amount, ocr_extracted_upi, ocr_extracted_date,
      ocr_confidence, ocr_match_score, ocr_flags_json, verification_status, admin_notes, is_sample
    ) VALUES (?, ?, 'upi', '421098760099', 250, 'Sample Participant 02', '16 Mar 2026 02:15 PM',
      ?, 'image/png', ?, ?,
      'completed', 'SAMPLE TEST RECEIPT\nPAYMENT SUCCESSFUL\nAMOUNT: INR 250.00\nUTR: 421098760099\nTO: demo.eventhub@dummybank',
      '421098760099', 250, 'demo.eventhub@dummybank', '16 Mar 2026 02:15 PM',
      90, 40, ?, 'flagged', 'Seeded sample mismatch receipt for verification queue testing.', 1)
  `).run(
    Number(r2.lastInsertRowid),
    payCfgId,
    f2.filename,
    f2.size,
    f2.sha256,
    JSON.stringify([
      { code: "CLAIMED_AMOUNT_MISMATCH", severity: "error", message: "Claimed amount (250) does not match expected fee (500)." },
      { code: "EXACT_REF_MATCH", severity: "ok", message: "OCR extracted transaction reference exactly matches claimed reference." },
    ])
  );

  // Sample Team 3 (Free workshop — verified)
  const t3 = db
    .prepare("INSERT INTO teams (event_id, team_code, name, institution, track, is_sample) VALUES (?, ?, ?, ?, ?, 1)")
    .run(event2Id, "TMP-S103", "Sample Solo Dev", "[COLLEGE_NAME]", "");
  const t3Id = Number(t3.lastInsertRowid);
  db.prepare(
    "INSERT INTO participants (team_id, event_id, full_name, email, phone, institution, department, year_of_study, role, is_sample) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)"
  ).run(t3Id, event2Id, "Sample Participant Free", "solo.free@example.invalid", "9000000005", "[COLLEGE_NAME]", "Department Placeholder", "Year 1", "leader");
  db.prepare(
    "INSERT INTO registrations (registration_code, event_id, team_id, status, amount_due, payment_required, notes, is_sample) VALUES (?, ?, ?, 'verified', 0, 0, 'Sample zero-fee registration.', 1)"
  ).run("EVT-SMP103", event2Id, t3Id);

  // Dev admin user (ONLY created if zero admins exist, with env-overridable or random password)
  const adminCount = db.prepare("SELECT COUNT(*) as cnt FROM admin_users").get().cnt;
  let createdAdminInfo = null;
  if (adminCount === 0) {
    const devEmail = (process.env.DEV_ADMIN_EMAIL || "admin.sample@example.invalid").trim().toLowerCase();
    const devPassword =
      process.env.DEV_ADMIN_PASSWORD?.trim() ||
      `Dev-${crypto.randomBytes(6).toString("hex")}`;
    db.prepare(
      "INSERT INTO admin_users (email, full_name, role, password_hash, active) VALUES (?, ?, 'super_admin', ?, 1)"
    ).run(devEmail, "Sample Dev Super Admin", hashPassword(devPassword));
    createdAdminInfo = { email: devEmail, password: devPassword };
  }

  db.exec("COMMIT");
  console.log("[seed:dev] Successfully seeded clearly labeled sample development data.");
  console.log("[seed:dev] Sample registration codes: EVT-SMP101 (pending), EVT-SMP102 (flagged), EVT-SMP103 (verified free)");
  console.log("[seed:dev] Sample leader emails: leader.alpha@example.invalid, leader.beta@example.invalid, solo.free@example.invalid");
  if (createdAdminInfo) {
    console.log("");
    console.log("  Created development admin account (change/remove before production):");
    console.log(`    Email:    ${createdAdminInfo.email}`);
    console.log(`    Password: ${createdAdminInfo.password}`);
    console.log("");
  }
} catch (err) {
  db.exec("ROLLBACK");
  throw err;
} finally {
  db.close();
}
