import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

const HEALTH_TIMEOUT_MS = 3000;

type DatabaseHealth = "ok" | "timeout" | "error" | "unconfigured" | "skipped";
type HealthStage = "env" | "url_validation" | "header_validation" | "fetch" | "response";

function sanitizeDiagnostic(raw: string): string {
  return raw
    .replace(/https?:\/\/[^\s"'<>]+/gi, "[url]")
    .replace(/[a-z0-9-]+\.supabase\.co/gi, "[supabase-host]")
    .replace(/sb_(secret|publishable)_[A-Za-z0-9_-]+/gi, "[key]")
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, "[jwt]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140);
}

/**
 * Reads runtime environment dynamically via bracket access so Next.js/Webpack
 * does NOT statically inline a stale build-time value for NEXT_PUBLIC_*.
 */
function readRuntimeEnv(key: string): string {
  return (process.env[key] ?? "").trim();
}

interface UrlDiagnostics {
  urlExists: boolean;
  startsWithHttps: boolean;
  urlParseOk: boolean;
  hasPathname: boolean;
  hasWhitespace: boolean;
  hasNonAscii: boolean;
  urlLen: number;
  buildVsRuntimeDiffer: boolean;
}

function inspectAndValidateBaseUrl(
  rawUrl: string,
  inlinedUrl: string
): { ok: true; origin: string; diag: UrlDiagnostics } | { ok: false; detail: string; diag: UrlDiagnostics } {
  const trimmedNoSlash = rawUrl.replace(/\/+$/, "");
  const diag: UrlDiagnostics = {
    urlExists: trimmedNoSlash.length > 0,
    startsWithHttps: /^https:\/\//i.test(trimmedNoSlash),
    urlParseOk: false,
    hasPathname: false,
    hasWhitespace: /\s/.test(trimmedNoSlash),
    hasNonAscii: /[^\x20-\x7e]/.test(trimmedNoSlash),
    urlLen: trimmedNoSlash.length,
    buildVsRuntimeDiffer: Boolean(inlinedUrl && rawUrl && inlinedUrl !== trimmedNoSlash),
  };

  if (!trimmedNoSlash) {
    return { ok: false, detail: "empty_supabase_url", diag };
  }
  if (/^["']|["']$/.test(trimmedNoSlash)) {
    return { ok: false, detail: "url_wrapped_in_quotes", diag };
  }
  if (!/^https?:\/\//i.test(trimmedNoSlash)) {
    return { ok: false, detail: "url_missing_http_scheme", diag };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmedNoSlash);
    diag.urlParseOk = true;
  } catch (err) {
    const reason = diag.hasNonAscii
      ? "contains_non_ascii_chars"
      : diag.hasWhitespace
      ? "contains_internal_whitespace"
      : /[<>]/.test(trimmedNoSlash)
      ? "contains_angle_brackets"
      : trimmedNoSlash === "https://" || trimmedNoSlash === "http://"
      ? "empty_hostname"
      : err instanceof Error
      ? sanitizeDiagnostic(`${err.name}: ${err.message}`)
      : "invalid_url";
    return { ok: false, detail: reason, diag };
  }

  diag.hasPathname = parsed.pathname !== "/" && parsed.pathname !== "";
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { ok: false, detail: `unsupported_protocol_${parsed.protocol}`, diag };
  }
  if (diag.hasPathname) {
    return {
      ok: false,
      detail: `unexpected_url_path_segments=${parsed.pathname.split("/").filter(Boolean).length}`,
      diag,
    };
  }
  return { ok: true, origin: parsed.origin, diag };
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
  if (!/^[\x21-\x7e]+$/.test(rawKey)) {
    return { ok: false, detail: "key_contains_invalid_header_chars" };
  }
  return { ok: true };
}

async function probeSupabaseRest(): Promise<{
  status: DatabaseHealth;
  stage: HealthStage;
  urlDiag?: UrlDiagnostics;
  httpStatus?: number;
  errorName?: string;
  errorMessage?: string;
  pgCode?: string;
}> {
  const runtimeUrl = readRuntimeEnv("NEXT_PUBLIC_SUPABASE_URL");
  const inlinedUrl = env.supabaseUrl;
  const url = runtimeUrl || inlinedUrl;
  const secretKey =
    readRuntimeEnv("SUPABASE_SECRET_KEY") ||
    readRuntimeEnv("SUPABASE_SERVICE_ROLE_KEY") ||
    env.supabaseSecretKey;

  const urlCheck = inspectAndValidateBaseUrl(url, inlinedUrl);
  if (!url && !secretKey) {
    return {
      status: "unconfigured",
      stage: "env",
      urlDiag: urlCheck.diag,
      errorName: "ConfigError",
      errorMessage: "missing_url_and_key",
    };
  }
  if (!url) {
    return {
      status: "unconfigured",
      stage: "env",
      urlDiag: urlCheck.diag,
      errorName: "ConfigError",
      errorMessage: "missing_supabase_url",
    };
  }
  if (!secretKey) {
    return {
      status: "unconfigured",
      stage: "env",
      urlDiag: urlCheck.diag,
      errorName: "ConfigError",
      errorMessage: "missing_supabase_secret_key",
    };
  }

  if (!urlCheck.ok) {
    return {
      status: "error",
      stage: "url_validation",
      urlDiag: urlCheck.diag,
      errorName: "TypeError",
      errorMessage: urlCheck.detail,
    };
  }

  const keyCheck = validateHeaderKey(secretKey);
  if (!keyCheck.ok) {
    return {
      status: "error",
      stage: "header_validation",
      urlDiag: urlCheck.diag,
      errorName: "TypeError",
      errorMessage: keyCheck.detail,
    };
  }

  const headers: Record<string, string> = {
    apikey: secretKey,
    Accept: "application/json",
  };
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
        urlDiag: urlCheck.diag,
        errorName: err.name,
        errorMessage: `exceeded_${HEALTH_TIMEOUT_MS}ms`,
      };
    }
    const cause =
      err instanceof Error && "cause" in err
        ? (err.cause as { code?: unknown; message?: unknown; name?: unknown } | undefined)
        : undefined;
    const causeCode =
      typeof cause?.code === "string" && /^[A-Z0-9_]{2,40}$/i.test(cause.code)
        ? cause.code
        : undefined;
    const causeMsg =
      typeof cause?.message === "string"
        ? sanitizeDiagnostic(cause.message)
        : undefined;
    const baseMsg = err instanceof Error ? sanitizeDiagnostic(err.message) : "fetch_failed";
    return {
      status: "error",
      stage: "fetch",
      urlDiag: urlCheck.diag,
      errorName: err instanceof Error ? err.name : "UnknownError",
      errorMessage: [
        baseMsg,
        causeCode ? `cause_code=${causeCode}` : "",
        causeMsg ? `cause_msg=${causeMsg}` : "",
      ]
        .filter(Boolean)
        .join(" "),
    };
  }

  if (res.ok) {
    return { status: "ok", stage: "response", urlDiag: urlCheck.diag, httpStatus: res.status };
  }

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
    urlDiag: urlCheck.diag,
    httpStatus: res.status,
    errorName: "HttpError",
    errorMessage: `http_${res.status}`,
    pgCode,
  };
}

/**
 * Lightweight, zero-SQLite health endpoint for Render & uptime monitors.
 * Reads runtime environment dynamically (avoids stale NEXT_PUBLIC_* build-time inlining).
 *
 * - `GET /api/health`: returns HTTP 200 within <=3s for Render liveness probes.
 * - `GET /api/health?strict=1`: returns HTTP 503 if database is not "ok".
 *
 * Never logs or returns actual URLs, API keys, passwords, or tokens.
 */
export async function GET(req: NextRequest) {
  const startedAt = Date.now();
  const strict = req.nextUrl.searchParams.get("strict") === "1";

  let provider: "sqlite" | "supabase" | "invalid" = "invalid";
  let database: DatabaseHealth = "error";
  let stage: HealthStage = "env";
  let urlDiag: UrlDiagnostics | undefined;
  let httpStatus: number | undefined;
  let errorName: string | undefined;
  let errorMessage: string | undefined;
  let pgCode: string | undefined;

  try {
    const rawProvider = (readRuntimeEnv("DATABASE_PROVIDER") || "sqlite").toLowerCase();
    if (rawProvider === "supabase" || rawProvider === "sqlite") {
      provider = rawProvider;
    } else {
      throw new Error("invalid_provider");
    }

    if (provider === "supabase") {
      const check = await probeSupabaseRest();
      database = check.status;
      stage = check.stage;
      urlDiag = check.urlDiag;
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
    if (urlDiag) {
      parts.push(
        `url_exists=${urlDiag.urlExists}`,
        `starts_with_https=${urlDiag.startsWithHttps}`,
        `url_parse_ok=${urlDiag.urlParseOk}`,
        `has_pathname=${urlDiag.hasPathname}`,
        `has_whitespace=${urlDiag.hasWhitespace}`,
        `has_non_ascii=${urlDiag.hasNonAscii}`,
        `url_len=${urlDiag.urlLen}`,
        `build_vs_runtime_differ=${urlDiag.buildVsRuntimeDiffer}`
      );
    }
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
