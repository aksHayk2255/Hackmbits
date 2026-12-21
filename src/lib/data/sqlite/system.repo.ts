import { getDb, runInTransaction } from "../../db/connection";
import type {
  ClearedSampleCounts,
  RateLimitCheckResult,
  SampleCountsMap,
  SystemRepository,
} from "../contracts";

export const sqliteSystemRepository: SystemRepository = {
  async ping(): Promise<void> {
    const db = getDb();
    db.prepare("SELECT 1").get();
  },

  async checkRateLimit(
    key: string,
    maxRequests: number,
    windowSeconds: number
  ): Promise<RateLimitCheckResult> {
    const db = getDb();
    const now = Math.floor(Date.now() / 1000);
    const windowStartCutoff = now - windowSeconds;

    const row = db
      .prepare("SELECT count, window_start FROM rate_limits WHERE key = ?")
      .get(key) as { count: number; window_start: number } | undefined;

    if (!row || row.window_start <= windowStartCutoff) {
      db.prepare(
        "INSERT OR REPLACE INTO rate_limits (key, count, window_start) VALUES (?, 1, ?)"
      ).run(key, now);
      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - 1),
        retryAfterSeconds: 0,
      };
    }

    if (row.count >= maxRequests) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, row.window_start + windowSeconds - now),
      };
    }

    db.prepare("UPDATE rate_limits SET count = count + 1 WHERE key = ?").run(key);
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - (row.count + 1)),
      retryAfterSeconds: 0,
    };
  },

  async getSampleCounts(): Promise<SampleCountsMap> {
    const db = getDb();
    const tables = [
      "events",
      "announcements",
      "teams",
      "participants",
      "registrations",
      "payment_submissions",
    ] as const;

    const counts: SampleCountsMap = {};
    for (const table of tables) {
      const row = db
        .prepare(`
          SELECT
            COALESCE(SUM(CASE WHEN is_sample = 1 THEN 1 ELSE 0 END), 0) AS sample,
            COALESCE(SUM(CASE WHEN is_sample = 0 THEN 1 ELSE 0 END), 0) AS live
          FROM ${table}
        `)
        .get() as { sample: number; live: number };
      counts[table] = { sample: row.sample, live: row.live };
    }
    return counts;
  },

  async clearSampleData(): Promise<ClearedSampleCounts> {
    const db = getDb();
    return runInTransaction(db, () => {
      const pay = Number(db.prepare("DELETE FROM payment_submissions WHERE is_sample = 1").run().changes);
      const reg = Number(db.prepare("DELETE FROM registrations WHERE is_sample = 1").run().changes);
      const part = Number(db.prepare("DELETE FROM participants WHERE is_sample = 1").run().changes);
      const team = Number(db.prepare("DELETE FROM teams WHERE is_sample = 1").run().changes);
      const ann = Number(db.prepare("DELETE FROM announcements WHERE is_sample = 1").run().changes);
      const evt = Number(db.prepare("DELETE FROM events WHERE is_sample = 1").run().changes);
      return { pay, reg, part, team, ann, evt };
    });
  },
};
