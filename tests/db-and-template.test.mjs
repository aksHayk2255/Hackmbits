import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { bootstrapDatabase } from "../scripts/_db-helper.mjs";

test("Template bootstrap populates only placeholders and zero real events/users", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "eventhub-test-"));
  const dbPath = path.join(tmpDir, "test.db");
  const db = bootstrapDatabase(dbPath);

  try {
    const settings = db.prepare("SELECT key, value FROM site_settings").all();
    const map = Object.fromEntries(settings.map((s) => [s.key, s.value]));

    assert.equal(map.event_name, "[EVENT_NAME]");
    assert.equal(map.event_tagline, "[EVENT_TAGLINE]");
    assert.equal(map.college_name, "[COLLEGE_NAME]");
    assert.equal(map.iedc_name, "[IEDC_NAME]");
    assert.equal(map.event_date, "[EVENT_DATE]");
    assert.equal(map.event_venue, "[EVENT_VENUE]");
    assert.equal(map.registration_fee, "[REGISTRATION_FEE]");
    assert.equal(map.team_size, "[TEAM_SIZE]");
    assert.equal(map.contact_email, "[CONTACT_EMAIL]");
    assert.equal(map.contact_number, "[CONTACT_NUMBER]");
    assert.equal(map.template_mode, "true");

    // Zero fake events, teams, participants, registrations, or admins in clean bootstrap
    assert.equal(db.prepare("SELECT COUNT(*) as c FROM events").get().c, 0);
    assert.equal(db.prepare("SELECT COUNT(*) as c FROM teams").get().c, 0);
    assert.equal(db.prepare("SELECT COUNT(*) as c FROM participants").get().c, 0);
    assert.equal(db.prepare("SELECT COUNT(*) as c FROM registrations").get().c, 0);
    assert.equal(db.prepare("SELECT COUNT(*) as c FROM admin_users").get().c, 0);

    // Dummy payment config placeholder exists
    const payCfg = db.prepare("SELECT * FROM payment_configs").get();
    assert.equal(payCfg.upi_id, "[UPI_ID]");
    assert.equal(payCfg.is_dummy, 1);
  } finally {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Sample data isolation preserves live records when clearing is_sample = 1", () => {
  const db = bootstrapDatabase(":memory:");
  try {
    db.prepare(
      "INSERT INTO events (slug, title, status, is_sample) VALUES ('sample-ev', 'Sample', 'published', 1)"
    ).run();
    db.prepare(
      "INSERT INTO events (slug, title, status, is_sample) VALUES ('live-ev', 'Live', 'published', 0)"
    ).run();

    db.prepare("DELETE FROM events WHERE is_sample = 1").run();
    const remaining = db.prepare("SELECT slug FROM events").all();
    assert.deepEqual(
      remaining.map((r) => r.slug),
      ["live-ev"]
    );
  } finally {
    db.close();
  }
});
