import { bootstrapDatabase, hashPassword } from "./_db-helper.mjs";

const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD || "";
const fullName = (process.env.ADMIN_NAME || "EventHub Administrator").trim();
const role = process.env.ADMIN_ROLE || "super_admin";

if (!email || !password) {
  console.error("Usage:");
  console.error("  $env:ADMIN_EMAIL='you@example.org'; $env:ADMIN_PASSWORD='YourStrongPassword123'; npm run admin:create");
  process.exit(1);
}
if (password.length < 10) {
  console.error("Error: ADMIN_PASSWORD must be at least 10 characters long.");
  process.exit(1);
}
if (!["super_admin", "organizer", "verifier"].includes(role)) {
  console.error("Error: ADMIN_ROLE must be super_admin, organizer, or verifier.");
  process.exit(1);
}

const db = bootstrapDatabase();
const existing = db.prepare("SELECT id FROM admin_users WHERE email = ?").get(email);
if (existing) {
  db.prepare(
    "UPDATE admin_users SET full_name = ?, role = ?, password_hash = ?, active = 1 WHERE id = ?"
  ).run(fullName, role, hashPassword(password), existing.id);
  console.log(`[admin:create] Updated existing admin user: ${email} (${role})`);
} else {
  db.prepare(
    "INSERT INTO admin_users (email, full_name, role, password_hash, active) VALUES (?, ?, ?, ?, 1)"
  ).run(email, fullName, role, hashPassword(password));
  console.log(`[admin:create] Created admin user: ${email} (${role})`);
}
db.close();
