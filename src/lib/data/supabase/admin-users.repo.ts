import type { SupabaseClient } from "@supabase/supabase-js";
import type { AdminUser, EntityId } from "../../types";
import type {
  AdminUsersRepository,
  AdminUserWithHash,
  CreateAdminUserInput,
} from "../contracts";
import type { SupabaseAdminProfileRow } from "../../supabase/types";
import { throwMappedSupabaseError } from "./helpers";

function mapAdminProfile(row: SupabaseAdminProfileRow): AdminUser {
  return {
    id: row.id,
    auth_user_id: row.auth_user_id,
    email: row.email,
    full_name: row.full_name,
    role: row.role,
    active: row.active ? 1 : 0,
    last_login_at: row.last_login_at,
    created_at: row.created_at,
  };
}

export function createSupabaseAdminUsersRepository(
  getClient: () => SupabaseClient
): AdminUsersRepository {
  return {
    async countAll(): Promise<number> {
      const client = getClient();
      const { count, error } = await client
        .from("admin_profiles")
        .select("id", { count: "exact", head: true });
      if (error) throwMappedSupabaseError("adminUsers.countAll", error);
      return count || 0;
    },

    async listAll(): Promise<AdminUser[]> {
      const client = getClient();
      const { data, error } = await client
        .from("admin_profiles")
        .select("id, auth_user_id, email, full_name, role, active, last_login_at, created_at, updated_at, password_hash")
        .order("created_at", { ascending: false });
      if (error) throwMappedSupabaseError("adminUsers.listAll", error);
      return ((data || []) as SupabaseAdminProfileRow[]).map(mapAdminProfile);
    },

    async findById(id: EntityId): Promise<AdminUser | null> {
      const client = getClient();
      const { data, error } = await client
        .from("admin_profiles")
        .select("*")
        .eq("id", String(id))
        .maybeSingle();
      if (error) throwMappedSupabaseError("adminUsers.findById", error);
      return data ? mapAdminProfile(data as SupabaseAdminProfileRow) : null;
    },

    async findByAuthUserId(authUserId: string): Promise<AdminUser | null> {
      const client = getClient();
      const { data, error } = await client
        .from("admin_profiles")
        .select("*")
        .eq("auth_user_id", authUserId)
        .eq("active", true)
        .maybeSingle();
      if (error) throwMappedSupabaseError("adminUsers.findByAuthUserId", error);
      return data ? mapAdminProfile(data as SupabaseAdminProfileRow) : null;
    },

    async findByEmailWithHash(email: string): Promise<AdminUserWithHash | null> {
      const client = getClient();
      const { data, error } = await client
        .from("admin_profiles")
        .select("*")
        .ilike("email", email.trim().toLowerCase())
        .maybeSingle();
      if (error) throwMappedSupabaseError("adminUsers.findByEmailWithHash", error);
      if (!data) return null;
      const row = data as SupabaseAdminProfileRow;
      return {
        ...mapAdminProfile(row),
        password_hash: row.password_hash || "",
      };
    },

    async existsByEmail(email: string): Promise<boolean> {
      const client = getClient();
      const { data, error } = await client
        .from("admin_profiles")
        .select("id")
        .ilike("email", email.trim().toLowerCase())
        .maybeSingle();
      if (error) throwMappedSupabaseError("adminUsers.existsByEmail", error);
      return Boolean(data);
    },

    async create(input: CreateAdminUserInput): Promise<string> {
      const client = getClient();
      const { data, error } = await client
        .from("admin_profiles")
        .insert({
          email: input.email.trim().toLowerCase(),
          full_name: input.full_name,
          role: input.role,
          password_hash: input.password_hash,
          auth_user_id: input.auth_user_id || null,
          active: true,
        })
        .select("id")
        .single();
      if (error) throwMappedSupabaseError("adminUsers.create", error);
      return (data as { id: string }).id;
    },

    async updateActive(id: EntityId, active: boolean): Promise<void> {
      const client = getClient();
      const { error } = await client
        .from("admin_profiles")
        .update({ active })
        .eq("id", String(id));
      if (error) throwMappedSupabaseError("adminUsers.updateActive", error);
    },

    async updateRole(id: EntityId, role): Promise<void> {
      const client = getClient();
      const { error } = await client
        .from("admin_profiles")
        .update({ role })
        .eq("id", String(id));
      if (error) throwMappedSupabaseError("adminUsers.updateRole", error);
    },

    async updatePasswordHash(id: EntityId, passwordHash: string): Promise<void> {
      const client = getClient();
      const { error } = await client
        .from("admin_profiles")
        .update({ password_hash: passwordHash })
        .eq("id", String(id));
      if (error) throwMappedSupabaseError("adminUsers.updatePasswordHash", error);
    },

    async updateLastLogin(id: EntityId): Promise<void> {
      const client = getClient();
      const { error } = await client
        .from("admin_profiles")
        .update({ last_login_at: new Date().toISOString() })
        .eq("id", String(id));
      if (error) throwMappedSupabaseError("adminUsers.updateLastLogin", error);
    },

    async linkAuthUserId(id: EntityId, authUserId: string): Promise<void> {
      const client = getClient();
      const { error } = await client
        .from("admin_profiles")
        .update({ auth_user_id: authUserId })
        .eq("id", String(id));
      if (error) throwMappedSupabaseError("adminUsers.linkAuthUserId", error);
    },

    // Transitional session methods preserved for contract compatibility
    async createSession(params): Promise<void> {
      const client = getClient();
      await client
        .from("admin_sessions")
        .delete()
        .lte("expires_at", new Date().toISOString());
      const { error } = await client.from("admin_sessions").insert({
        token_hash: params.tokenHash,
        admin_profile_id: String(params.userId),
        expires_at: params.expiresAtSql,
        ip_address: params.ipAddress.slice(0, 64),
        user_agent: params.userAgent.slice(0, 255),
      });
      if (error) throwMappedSupabaseError("adminUsers.createSession", error);
      await this.updateLastLogin(params.userId);
    },

    async deleteSessionByTokenHash(tokenHash: string): Promise<void> {
      const client = getClient();
      const { error } = await client
        .from("admin_sessions")
        .delete()
        .eq("token_hash", tokenHash);
      if (error) throwMappedSupabaseError("adminUsers.deleteSessionByTokenHash", error);
    },

    async deleteSessionsByUserId(userId: EntityId): Promise<void> {
      const client = getClient();
      const { error } = await client
        .from("admin_sessions")
        .delete()
        .eq("admin_profile_id", String(userId));
      if (error) throwMappedSupabaseError("adminUsers.deleteSessionsByUserId", error);
    },

    async findAdminByActiveSessionHash(tokenHash: string): Promise<AdminUser | null> {
      const client = getClient();
      const { data, error } = await client
        .from("admin_sessions")
        .select("admin_profiles(*), expires_at")
        .eq("token_hash", tokenHash)
        .gt("expires_at", new Date().toISOString())
        .maybeSingle();
      if (error) throwMappedSupabaseError("adminUsers.findAdminByActiveSessionHash", error);
      if (!data) return null;
      const profile = (
        data as unknown as { admin_profiles: SupabaseAdminProfileRow | null }
      ).admin_profiles;
      if (!profile || !profile.active) return null;
      return mapAdminProfile(profile);
    },
  };
}
