import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

const HEALTH_TIMEOUT_MS = 3000;

type DatabaseHealth = "ok" | "timeout" | "error" | "unconfigured" | "skipped";
type HealthStage = "env" | "url_validation" | "header_validation" | "fetch" | "response";

function sanitizeDiagnostic(raw: string): string {
  return raw
    .replace(/https?:\/\/[^\s"'<>]+/gi, "[url]")
    .replace(/sb_(secret|publishable)_[A-Za-z0-9_-]+/gi, "[key]")
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, "[jwt]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140);
}

function validateBaseUrl(rawUrl: string): { ok: true; origin: string } | { ok: false; detail: string } {
  if (!rawUrl) {
    return { ok: false, detail: "empty_supabase_url" };
  }
  if (/^["']|["']$/.test(rawUrl)) {
    return { ok: false, detail: "url_wrapped_in_quotes" };
  }
  if (!/^https?:\/\//i.test(rawUrl)) {
    return { ok: false, detail: "url_missing_http_scheme" };
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch (err) {
    return {
      ok: false,
      detail: err instanceof Error ? sanitizeDiagnostic(`${err.name}: ${err.message}`) : "invalid_url",
    };
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { ok: false, detail: `unsupported_protocol_${parsed.protocol}` };
  }
  if (parsed.pathname !== "/" && parsed.pathname !== "") {
    return { ok: false, detail: `unexpected_url_path_segments=${parsed.pathname.split("/").filter(Boolean).length}` };
  }
  return { ok: true, origin: parsed.origin };
}

function validateHeaderKey(rawKey: string): { ok: true } | { ok: false; detail: string } {
  if (!rawKey) {
    return { ok: false, detail: "empty_secret_key" };
  }
  if (/^["']|["']$/.test(rawKey)) {
    return { ok: false, detail: "key_wrapped_in_quotes" };
  }
  if (/[\r\n]/.test(rawKey)) {
    return { ok: false, detail: "key_contains_newline" };
  }
  // Check ByteString safety (ASCII printable 0x21..0x7E)
  if (!/^[\x21-\x7e]+$/.test(rawKey)) {
    return { ok: false, detail: "key_contains_invalid_header_chars" };
  }
  return { ok: true };
}

async function probeSupabaseRest(): Promise<{
  status: DatabaseHealth;
  stage: HealthStage;
  httpStatus?: number;
  errorName?: string;
  errorMessage?: string;
  pgCode?: string;
}> {
  const url = env.supabaseUrl;
  const secretKey = env.supabaseSecretKey;

  if (!url || !secretKey) {
    return {
      status: "unconfigured",
      stage: "env",
      errorName: "ConfigError",
      errorMessage: !url && !secretKey
        ? "missing_url_and_key"
        : !url
        ? "missing_supabase_url"
        : "missing_supabase_secret_key",
    };
  }

  const urlCheck = validateBaseUrl(url);
  if (!urlCheck.ok) {
    return {
      status: "error",
      stage: "url_validation",
      errorName: "TypeError",
      errorMessage: urlCheck.detail,
    };
  }

  const keyCheck = validateHeaderKey(secretKey);
  if (!keyCheck.ok) {
    return {
      status: "error",
      stage: "header_validation",
      errorName: "TypeError",
      errorMessage: keyCheck.detail,
    };
  }

  const headers: Record<string, string> = {
    apikey: secretKey,
    Accept: "application/json",
  };
  // Legacy JWT service_role keys also expect Authorization: Bearer
  if (!secretKey.startsWith("sb_")) {
    headers.Authorization = `Bearer ${secretKey}`;
  }

  const endpoint = `${urlCheck.origin}/rest/v1/site_settings?select=key&limit=1`;

  let signal: AbortSignal | undefined;
  try {
    if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
      signal = AbortSignal.timeout(HEALTH_TIMEOUT_MS);
    }
  } catch {
    signal = undefined;
  }

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: "GET",
      headers,
      cache: "no-store",
      signal,
    });
  } catch (err) {
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
      return {
        status: "timeout",
        stage: "fetch",
        errorName: err.name,
        errorMessage: `exceeded_${HEALTH_TIMEOUT_MS}ms`,
      };
    }
    return {
      status: "error",
      stage: "fetch",
      errorName: err instanceof Error ? err.name : "UnknownError",
      errorMessage:
        err instanceof Error
          ? sanitizeDiagnostic(err.message)
          : "fetch_failed",
    };
  }

  if (res.ok) {
    return { status: "ok", stage: "response", httpStatus: res.status };
  }

  // Extract only safe PostgREST error code on non-2xx responses (never raw body/URL/keys)
  let pgCode: string | undefined;
  try {
    const json = (await res.json()) as { code?: unknown };
    if (typeof json?.code === "string" && /^[A-Z0-9_]{3,20}$/.test(json.code)) {
      pgCode = json.code;
    }
  } catch {
    // non-JSON response
  }

  return {
    status: "error",
    stage: "response",
    httpStatus: res.status,
    errorName: "HttpError",
    errorMessage: `http_${res.status}`,
    pgCode,
  };
}

/**
 * Lightweight, zero-SQLite health endpoint for Render & uptime monitors.
 *
 * - `GET /api/health`: returns HTTP 200 within <=3s for Render liveness probes,
 *   including actual Supabase database health (`database: "ok" | ...`).
 * - `GET /api/health?strict=1`: returns HTTP 503 if the database check is not "ok".
 *
 * Never logs or returns API keys, passwords, tokens, or full project URLs.
 */
export async function GET(req: NextRequest) {
  const startedAt = Date.now();
  const strict = req.nextUrl.searchParams.get("strict") === "1";

  let provider: "sqlite" | "supabase" | "invalid" = "invalid";
  let database: DatabaseHealth = "error";
  let stage: HealthStage = "env";
  let httpStatus: number | undefined;
  let errorName: string | undefined;
  let errorMessage: string | undefined;
  let pgCode: string | undefined;

  try {
    provider = env.databaseProvider;
    if (provider === "supabase") {
      const check = await probeSupabaseRest();
      database = check.status;
      stage = check.stage;
      httpStatus = check.httpStatus;
      errorName = check.errorName;
      errorMessage = check.errorMessage;
      pgCode = check.pgCode;
    } else {
      database = "skipped";
      stage = "env";
    }
  } catch (err) {
    database = "error";
    stage = "env";
    errorName = err instanceof Error ? err.name : "ConfigError";
    errorMessage = "invalid_database_provider";
  }

  const latencyMs = Date.now() - startedAt;

  if (database !== "ok") {
    const parts = [
      `[health]`,
      `provider=${provider}`,
      `database=${database}`,
      `stage=${stage}`,
      `latency_ms=${latencyMs}`,
    ];
    if (httpStatus !== undefined) parts.push(`http_status=${httpStatus}`);
    if (pgCode) parts.push(`pg_code=${pgCode}`);
    if (errorName) parts.push(`error_name=${errorName}`);
    if (errorMessage) parts.push(`error_message="${errorMessage}"`);
    console.warn(parts.join(" "));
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
