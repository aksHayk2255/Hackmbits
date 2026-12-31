import type { SupabaseClient } from "@supabase/supabase-js";
import type { DataLayer } from "../contracts";
import { getSupabaseAdminClient } from "../../supabase/admin";
import { createSupabaseEventsRepository } from "./events.repo";
import { createSupabaseAnnouncementsRepository } from "./announcements.repo";
import { createSupabaseTeamsRepository } from "./teams.repo";
import { createSupabaseParticipantsRepository } from "./participants.repo";
import { createSupabaseRegistrationsRepository } from "./registrations.repo";
import { createSupabasePaymentsRepository } from "./payments.repo";
import { createSupabasePaymentConfigsRepository } from "./payment-configs.repo";
import { createSupabaseAdminUsersRepository } from "./admin-users.repo";
import { createSupabaseAuditLogsRepository } from "./audit-logs.repo";
import { createSupabaseSiteSettingsRepository } from "./site-settings.repo";
import { createSupabaseSystemRepository } from "./system.repo";
import { createSupabaseParticipantAuthRepository } from "./participant-auth.repo";

/**
 * Builds a complete Supabase DataLayer backed by a provided SupabaseClient
 * (allowing dependency injection in tests and using the server-only
 * service-role client by default in trusted Next.js API routes/SSR).
 */
export function createSupabaseDataLayer(
  getClient: () => SupabaseClient
): DataLayer {
  return {
    provider: "supabase",
    events: createSupabaseEventsRepository(getClient),
    announcements: createSupabaseAnnouncementsRepository(getClient),
    teams: createSupabaseTeamsRepository(getClient),
    participants: createSupabaseParticipantsRepository(getClient),
    registrations: createSupabaseRegistrationsRepository(getClient),
    payments: createSupabasePaymentsRepository(getClient),
    paymentConfigs: createSupabasePaymentConfigsRepository(getClient),
    adminUsers: createSupabaseAdminUsersRepository(getClient),
    auditLogs: createSupabaseAuditLogsRepository(getClient),
    siteSettings: createSupabaseSiteSettingsRepository(getClient),
    system: createSupabaseSystemRepository(getClient),
    participantAuth: createSupabaseParticipantAuthRepository(getClient),
  };
}

let defaultInstance: DataLayer | null = null;

export function getSupabaseDataLayer(): DataLayer {
  if (!defaultInstance) {
    defaultInstance = createSupabaseDataLayer(getSupabaseAdminClient);
  }
  return defaultInstance;
}
