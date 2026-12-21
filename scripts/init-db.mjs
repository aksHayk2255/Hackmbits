import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const dbPath = path.isAbsolute(process.env.DATABASE_PATH || "")
  ? process.env.DATABASE_PATH
  : path.resolve(process.cwd(), process.env.DATABASE_PATH || "./data/eventhub.db");

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

// Minimal self-contained runner that imports TypeScript-free schema SQL via node
// Wait: we use a shared helper so scripts work straight in Node without tsx.
const { bootstrapDatabase } = await import("./_db-helper.mjs");
const db = bootstrapDatabase(dbPath);

const settingsCount = db.prepare("SELECT COUNT(*) as cnt FROM site_settings").get().cnt;
const configCount = db.prepare("SELECT COUNT(*) as cnt FROM payment_configs").get().cnt;
const eventsCount = db.prepare("SELECT COUNT(*) as cnt FROM events").get().cnt;

console.log(`[db:init] Database initialized at: ${dbPath}`);
console.log(`[db:init] Placeholder settings: ${settingsCount} | Payment configs: ${configCount} | Events: ${eventsCount}`);
db.close();
