import type { DataLayer } from "../contracts";
import { sqliteEventsRepository } from "./events.repo";
import { sqliteAnnouncementsRepository } from "./announcements.repo";
import { sqliteTeamsRepository } from "./teams.repo";
import { sqliteParticipantsRepository } from "./participants.repo";
import { sqliteRegistrationsRepository } from "./registrations.repo";
import { sqlitePaymentsRepository } from "./payments.repo";
import { sqlitePaymentConfigsRepository } from "./payment-configs.repo";
import { sqliteAdminUsersRepository } from "./admin-users.repo";
import { sqliteAuditLogsRepository } from "./audit-logs.repo";
import { sqliteSiteSettingsRepository } from "./site-settings.repo";
import { sqliteSystemRepository } from "./system.repo";
import { sqliteParticipantAuthRepository } from "./participant-auth.repo";

export const sqliteDataLayer: DataLayer = {
  provider: "sqlite",
  events: sqliteEventsRepository,
  announcements: sqliteAnnouncementsRepository,
  teams: sqliteTeamsRepository,
  participants: sqliteParticipantsRepository,
  registrations: sqliteRegistrationsRepository,
  payments: sqlitePaymentsRepository,
  paymentConfigs: sqlitePaymentConfigsRepository,
  adminUsers: sqliteAdminUsersRepository,
  auditLogs: sqliteAuditLogsRepository,
  siteSettings: sqliteSiteSettingsRepository,
  system: sqliteSystemRepository,
  participantAuth: sqliteParticipantAuthRepository,
};
