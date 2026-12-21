import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { env } from "../env";
import { applyMigrations } from "./schema";
import { bootstrapTemplateDefaults } from "./bootstrap";

let dbInstance: DatabaseSync | null = null;
let dbPathLoaded: string | null = null;

export function getDb(): DatabaseSync {
  const targetPath = env.databasePath;
  if (dbInstance && dbPathLoaded === targetPath) {
    return dbInstance;
  }

  if (targetPath !== ":memory:") {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  }

  const db = new DatabaseSync(targetPath);
  db.exec("PRAGMA foreign_keys = ON;");
  if (targetPath !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA busy_timeout = 5000;");
  }

  applyMigrations(db);
  bootstrapTemplateDefaults(db);

  dbInstance = db;
  dbPathLoaded = targetPath;
  return db;
}

export function resetDbConnectionForTests() {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore close errors during teardown
    }
  }
  dbInstance = null;
  dbPathLoaded = null;
}

export function runInTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // ignore rollback failure if already rolled back
    }
    throw err;
  }
}
