import { bootstrapDatabase } from "./_db-helper.mjs";

const db = bootstrapDatabase();

db.exec("BEGIN IMMEDIATE");
try {
  const payDel = db.prepare("DELETE FROM payment_submissions WHERE is_sample = 1").run();
  const regDel = db.prepare("DELETE FROM registrations WHERE is_sample = 1").run();
  const partDel = db.prepare("DELETE FROM participants WHERE is_sample = 1").run();
  const teamDel = db.prepare("DELETE FROM teams WHERE is_sample = 1").run();
  const annDel = db.prepare("DELETE FROM announcements WHERE is_sample = 1").run();
  const evtDel = db.prepare("DELETE FROM events WHERE is_sample = 1").run();
  db.exec("COMMIT");

  console.log("[seed:clear-dev] Cleared sample records:");
  console.log(`  Events: ${evtDel.changes}`);
  console.log(`  Announcements: ${annDel.changes}`);
  console.log(`  Teams: ${teamDel.changes}`);
  console.log(`  Participants: ${partDel.changes}`);
  console.log(`  Registrations: ${regDel.changes}`);
  console.log(`  Payment submissions: ${payDel.changes}`);
  console.log("[seed:clear-dev] Live records, settings, and admin accounts were preserved.");
} catch (err) {
  db.exec("ROLLBACK");
  throw err;
} finally {
  db.close();
}
