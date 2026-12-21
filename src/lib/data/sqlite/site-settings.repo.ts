import { getDb, runInTransaction } from "../../db/connection";
import { toPlainArray } from "../mappers";
import { settingsToMap } from "../../template";
import type { SiteSettingsRepository } from "../contracts";
import type { SiteSetting } from "../../types";

export const sqliteSiteSettingsRepository: SiteSettingsRepository = {
  async listAll(): Promise<SiteSetting[]> {
    const db = getDb();
    const rows = db
      .prepare("SELECT * FROM site_settings ORDER BY category, rowid")
      .all() as unknown as SiteSetting[];
    return toPlainArray(rows);
  },

  async getMap(): Promise<Record<string, string>> {
    const all = await this.listAll();
    return settingsToMap(all);
  },

  async updateMany(entries: Array<[string, string]>): Promise<string[]> {
    const db = getDb();
    const updatedKeys: string[] = [];

    runInTransaction(db, () => {
      const stmt = db.prepare(
        "UPDATE site_settings SET value = ?, updated_at = datetime('now') WHERE key = ?"
      );
      for (const [key, value] of entries) {
        const res = stmt.run(value, key);
        if (res.changes > 0) updatedKeys.push(key);
      }
    });

    return updatedKeys;
  },
};
