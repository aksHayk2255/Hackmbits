import { cache } from "react";
import { cookies } from "next/headers";
import { countAdminUsers, getCurrentAdmin } from "./auth";
import { env } from "./env";
import { getDataLayer } from "./data";
import { getAllSettings, getTemplateReadinessReport } from "./repositories";
import type { AdminUser, AuditLogRecord, SiteSetting } from "./types";

export type TemplateReadinessSummary = Awaited<
  ReturnType<typeof getTemplateReadinessReport>
>;

async function buildCookieHeader(): Promise<string> {
  const cookieStore = await cookies();
  return cookieStore
    .getAll()
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");
}

export interface AdminOverviewSsrData {
  setupRequired: boolean;
  admin: AdminUser | null;
  kpis: {
    teamsTotal: number;
    registrationsTotal: number;
    participantsTotal: number;
    individualRegistrations: number;
    pendingPayments: number;
    approvedPayments: number;
    rejectedPayments: number;
    verifiedRevenue: number;
  };
  readiness: TemplateReadinessSummary;
  recentRegistrations: Array<Record<string, unknown>>;
  pendingQueue: Array<Record<string, unknown>>;
}

/**
 * Resolves the authenticated admin for SSR pages.
 * - On Vercel (`BACKEND_ORIGIN` set): validates the incoming browser cookies
 *   against Render's `GET /api/admin/overview` — zero DB secrets required on Vercel.
 * - Locally / on Render: calls `getCurrentAdmin()` directly.
 */
export const getCurrentAdminForSsr = cache(async (): Promise<AdminUser | null> => {
  const backendOrigin = env.backendOrigin;
  if (backendOrigin) {
    const cookieHeader = await buildCookieHeader();
    if (!cookieHeader) return null;
    try {
      const res = await fetch(`${backendOrigin}/api/admin/overview`, {
        headers: { Cookie: cookieHeader },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as { admin?: AdminUser };
      return json.admin && json.admin.id ? json.admin : null;
    } catch {
      return null;
    }
  }

  return getCurrentAdmin();
});

export async function fetchAdminOverviewForSsr(): Promise<AdminOverviewSsrData> {
  const backendOrigin = env.backendOrigin;
  if (backendOrigin) {
    const emptyReadiness: TemplateReadinessSummary = {
      issues: [],
      isProductionReady: true,
      sampleTotal: 0,
      hasDummyPaymentConfig: false,
    };
    const emptyKpis = {
      teamsTotal: 0,
      registrationsTotal: 0,
      participantsTotal: 0,
      individualRegistrations: 0,
      pendingPayments: 0,
      approvedPayments: 0,
      rejectedPayments: 0,
      verifiedRevenue: 0,
    };

    try {
      const setupRes = await fetch(`${backendOrigin}/api/admin/auth/setup`, {
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      if (setupRes.ok) {
        const setupJson = (await setupRes.json()) as { setupRequired?: boolean };
        if (setupJson.setupRequired) {
          return {
            setupRequired: true,
            admin: null,
            kpis: emptyKpis,
            readiness: emptyReadiness,
            recentRegistrations: [],
            pendingQueue: [],
          };
        }
      }
    } catch {
      // continue to overview check
    }

    const cookieHeader = await buildCookieHeader();
    if (!cookieHeader) {
      return {
        setupRequired: false,
        admin: null,
        kpis: emptyKpis,
        readiness: emptyReadiness,
        recentRegistrations: [],
        pendingQueue: [],
      };
    }

    try {
      const res = await fetch(`${backendOrigin}/api/admin/overview`, {
        headers: { Cookie: cookieHeader },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        return {
          setupRequired: false,
          admin: null,
          kpis: emptyKpis,
          readiness: emptyReadiness,
          recentRegistrations: [],
          pendingQueue: [],
        };
      }
      const json = (await res.json()) as {
        admin?: AdminUser;
        kpis?: Partial<AdminOverviewSsrData["kpis"]>;
        readiness?: TemplateReadinessSummary;
        recentRegistrations?: Array<Record<string, unknown>>;
        pendingQueue?: Array<Record<string, unknown>>;
      };
      return {
        setupRequired: false,
        admin: json.admin ?? null,
        kpis: { ...emptyKpis, ...(json.kpis || {}) },
        readiness: json.readiness || emptyReadiness,
        recentRegistrations: Array.isArray(json.recentRegistrations) ? json.recentRegistrations : [],
        pendingQueue: Array.isArray(json.pendingQueue) ? json.pendingQueue : [],
      };
    } catch {
      return {
        setupRequired: false,
        admin: null,
        kpis: emptyKpis,
        readiness: emptyReadiness,
        recentRegistrations: [],
        pendingQueue: [],
      };
    }
  }

  // Local dev / Render direct mode
  if ((await countAdminUsers()) === 0) {
    return {
      setupRequired: true,
      admin: null,
      kpis: {
        teamsTotal: 0,
        registrationsTotal: 0,
        participantsTotal: 0,
        individualRegistrations: 0,
        pendingPayments: 0,
        approvedPayments: 0,
        rejectedPayments: 0,
        verifiedRevenue: 0,
      },
      readiness: {
        issues: [],
        isProductionReady: true,
        sampleTotal: 0,
        hasDummyPaymentConfig: false,
      },
      recentRegistrations: [],
      pendingQueue: [],
    };
  }

  const admin = await getCurrentAdmin();
  if (!admin) {
    return {
      setupRequired: false,
      admin: null,
      kpis: {
        teamsTotal: 0,
        registrationsTotal: 0,
        participantsTotal: 0,
        individualRegistrations: 0,
        pendingPayments: 0,
        approvedPayments: 0,
        rejectedPayments: 0,
        verifiedRevenue: 0,
      },
      readiness: {
        issues: [],
        isProductionReady: true,
        sampleTotal: 0,
        hasDummyPaymentConfig: false,
      },
      recentRegistrations: [],
      pendingQueue: [],
    };
  }

  const repo = getDataLayer();
  const [
    liveCounts,
    pendingPayments,
    verifiedRevenue,
    readiness,
    recentRegistrations,
    pendingQueue,
    allRegistrations,
    allPayments,
  ] = await Promise.all([
    repo.registrations.getLiveCounts(),
    repo.payments.countPendingOrFlagged(),
    repo.payments.sumApprovedAmount(),
    getTemplateReadinessReport(),
    repo.registrations.listRecentSummary(6),
    repo.payments.listPendingQueueSummary(6),
    repo.registrations.listAdmin({}),
    repo.payments.listAdmin("all"),
  ]);

  return {
    setupRequired: false,
    admin,
    kpis: {
      teamsTotal: liveCounts.activeTeams,
      registrationsTotal: liveCounts.activeRegistrations,
      participantsTotal: liveCounts.activeParticipants,
      individualRegistrations: allRegistrations.filter(
        (r) => r.status !== "cancelled" && Number(r.member_count) === 1
      ).length,
      pendingPayments,
      approvedPayments: allPayments.filter((p) => p.verification_status === "approved").length,
      rejectedPayments: allPayments.filter((p) => p.verification_status === "rejected").length,
      verifiedRevenue,
    },
    readiness,
    recentRegistrations: recentRegistrations as unknown as Array<Record<string, unknown>>,
    pendingQueue: pendingQueue as unknown as Array<Record<string, unknown>>,
  };
}

export async function fetchAdminAuditLogsForSsr(): Promise<AuditLogRecord[]> {
  const backendOrigin = env.backendOrigin;
  if (backendOrigin) {
    const cookieHeader = await buildCookieHeader();
    if (!cookieHeader) return [];
    try {
      const res = await fetch(`${backendOrigin}/api/admin/audit`, {
        headers: { Cookie: cookieHeader },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return [];
      const json = (await res.json()) as { logs?: AuditLogRecord[] };
      return Array.isArray(json.logs) ? json.logs : [];
    } catch {
      return [];
    }
  }

  return getDataLayer().auditLogs.listRecent(100);
}

export async function fetchAdminSettingsForSsr(): Promise<SiteSetting[]> {
  const backendOrigin = env.backendOrigin;
  if (backendOrigin) {
    const cookieHeader = await buildCookieHeader();
    if (!cookieHeader) return [];
    try {
      const res = await fetch(`${backendOrigin}/api/admin/settings`, {
        headers: { Cookie: cookieHeader },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return [];
      const json = (await res.json()) as { settings?: SiteSetting[] };
      return Array.isArray(json.settings) ? json.settings : [];
    } catch {
      return [];
    }
  }

  return getAllSettings();
}
