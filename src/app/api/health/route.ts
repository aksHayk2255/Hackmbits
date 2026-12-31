import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

const HEALTH_TIMEOUT_MS = 3000;

type DatabaseHealth = "ok" | "timeout" | "error" | "unconfigured" | "skipped";

async function probeSupabaseRest(): Promise<{ status: DatabaseHealth; reason?: string }> {
  const url = env.supabaseUrl;
  const secretKey = env.supabaseSecretKey;

  if (!url || !secretKey) {
    return { status: "unconfigured", reason: "missing_supabase_env" };
  }

  const headers: Record<string, string> = {
    apikey: secretKey,
    Accept: "application/json",
  };
  // Legacy JWT service_role keys also expect Authorization: Bearer
  if (!secretKey.startsWith("sb_")) {
    headers.Authorization = `Bearer ${secretKey}`;
  }

  try {
    const res = await fetch(`${url}/rest/v1/site_settings?select=key&limit=1`, {
      method: "GET",
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
    });

    if (res.ok) {
      return { status: "ok" };
    }
    return { status: "error", reason: `http_${res.status}` };
  } catch (err) {
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
      return { status: "timeout", reason: `exceeded_${HEALTH_TIMEOUT_MS}ms` };
    }
    return {
      status: "error",
      reason: err instanceof Error ? err.name : "network_error",
    };
  }
}

/**
 * Lightweight, zero-SQLite health endpoint for Render & uptime monitors.
 *
 * - `GET /api/health`: returns HTTP 200 within <=3s for Render liveness probes,
 *   including actual Supabase database health (`database: "ok" | ...`).
 * - `GET /api/health?strict=1`: returns HTTP 503 if the database check is not "ok".
 *
 * Never logs or returns API keys, project URLs, or secrets.
 */
export async function GET(req: NextRequest) {
  const startedAt = Date.now();
  const strict = req.nextUrl.searchParams.get("strict") === "1";

  let provider: "sqlite" | "supabase" | "invalid" = "invalid";
  let database: DatabaseHealth = "error";
  let reason: string | undefined;

  try {
    provider = env.databaseProvider;
    if (provider === "supabase") {
      const check = await probeSupabaseRest();
      database = check.status;
      reason = check.reason;
    } else {
      // Avoid importing node:sqlite inside the production health route;
      // report sqlite mode without forcing ephemeral DB initialization.
      database = "skipped";
    }
  } catch {
    database = "error";
    reason = "invalid_database_provider";
  }

  const latencyMs = Date.now() - startedAt;

  if (database !== "ok") {
    console.warn(
      `[health] provider=${provider} database=${database} latency_ms=${latencyMs}${
        reason ? ` reason=${reason}` : ""
      }`
    );
  }

  const healthy = database === "ok" || (!strict && provider !== "invalid");
  const statusCode = strict && database !== "ok" ? 503 : healthy ? 200 : 503;

  return NextResponse.json(
    {
      status: database === "ok" ? "ok" : strict ? "error" : "degraded",
      service: "iedc-eventhub",
      provider,
      database,
      latency_ms: latencyMs,
      timestamp: new Date().toISOString(),
    },
    {
      status: statusCode,
      headers: { "Cache-Control": "no-store, max-age=0" },
    }
  );
}
