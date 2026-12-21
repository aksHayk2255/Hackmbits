import type { SupabaseClient } from "@supabase/supabase-js";
import type { AuditLogRecord } from "../../types";
import type { AuditLogsRepository, CreateAuditLogInput } from "../contracts";
import type { SupabaseAuditLogRow } from "../../supabase/types";
import { throwMappedSupabaseError } from "./helpers";

export function createSupabaseAuditLogsRepository(
  getClient: () => SupabaseClient
): AuditLogsRepository {
  return {
    async listRecent(limit = 150): Promise<AuditLogRecord[]> {
      const client = getClient();
      const { data, error } = await client
        .from("audit_logs")
        .select("*, admin_profiles(email)")
        .order("created_at", { ascending: false })
        .limit(limit);

      if (error) throwMappedSupabaseError("auditLogs.listRecent", error);
      return ((data || []) as SupabaseAuditLogRow[]).map((row) => ({
        id: row.id,
        admin_user_id: row.admin_profile_id,
        admin_email: row.admin_profiles?.email ?? null,
        action: row.action,
        entity_type: row.entity_type,
        entity_id: row.entity_id,
        details_json: JSON.stringify(row.details ?? {}),
        ip_address: row.ip_address,
        created_at: row.created_at,
      }));
    },

    async create(input: CreateAuditLogInput): Promise<void> {
      const client = getClient();
      const { error } = await client.from("audit_logs").insert({
        admin_profile_id: input.admin_user_id ? String(input.admin_user_id) : null,
        action: input.action,
        entity_type: input.entity_type,
        entity_id: input.entity_id !== undefined ? String(input.entity_id) : "",
        details: input.details ?? {},
        ip_address: input.ip_address ?? "",
      });

      if (error) throwMappedSupabaseError("auditLogs.create", error);
    },
  };
}
