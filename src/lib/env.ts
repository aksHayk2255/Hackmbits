import path from "node:path";

function resolveProjectPath(envVal: string | undefined, fallbackRelative: string): string {
  const raw = envVal?.trim() || fallbackRelative;
  return path.isAbsolute(raw) ? raw : path.resolve(process.cwd(), raw);
}

export type DatabaseProvider = "sqlite" | "supabase";

export const env = {
  get nodeEnv() {
    return process.env.NODE_ENV || "development";
  },
  get isProduction() {
    return process.env.NODE_ENV === "production";
  },
  get databaseProvider(): DatabaseProvider {
    const raw = (process.env.DATABASE_PROVIDER || "sqlite").trim().toLowerCase();
    if (raw === "sqlite" || raw === "supabase") return raw;
    throw new Error(
      `Invalid DATABASE_PROVIDER "${raw}". Supported values are "sqlite" and "supabase".`
    );
  },
  get databasePath() {
    return resolveProjectPath(process.env.DATABASE_PATH, "./data/eventhub.db");
  },
  get uploadDir() {
    return resolveProjectPath(process.env.UPLOAD_DIR, "./storage/uploads/payments");
  },
  get tessdataDir() {
    return resolveProjectPath(process.env.TESSDATA_DIR, "./storage/tessdata");
  },
  get appBaseUrl() {
    return (process.env.APP_BASE_URL || "http://localhost:3000").replace(/\/+$/, "");
  },
  /**
   * Optional server-only backend origin for Vercel frontend-only proxy mode.
   * Leave unset locally and on Render so local /api/* route handlers execute directly.
   */
  get backendOrigin() {
    if (typeof window !== "undefined") {
      throw new Error("SECURITY VIOLATION: Attempted to read BACKEND_ORIGIN in browser code.");
    }
    const raw = (process.env.BACKEND_ORIGIN || "").trim();
    if (!raw) return "";
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "";
      if (parsed.pathname !== "/" && parsed.pathname !== "") return "";
      return parsed.origin;
    } catch {
      return "";
    }
  },
  get cookieSecure() {
    if (process.env.COOKIE_SECURE === "true") return true;
    if (process.env.COOKIE_SECURE === "false") return false;
    return (
      process.env.NODE_ENV === "production" &&
      (process.env.APP_BASE_URL || "").trim().toLowerCase().startsWith("https://")
    );
  },
  get trustProxy() {
    return process.env.TRUST_PROXY === "true";
  },
  get emailProvider(): "disabled" | "log" | "resend" {
    const raw = (process.env.EMAIL_PROVIDER || "disabled").trim().toLowerCase();
    if (raw === "resend" || raw === "log" || raw === "disabled") return raw;
    return "disabled";
  },
  get resendApiKey() {
    if (typeof window !== "undefined") {
      throw new Error("SECURITY VIOLATION: Attempted to read RESEND_API_KEY in browser code.");
    }
    return (process.env.RESEND_API_KEY || "").trim();
  },
  get emailFrom() {
    return (process.env.EMAIL_FROM || "").trim();
  },
  get emailReplyTo() {
    return (process.env.EMAIL_REPLY_TO || "").trim();
  },
  get ocrEnabled() {
    return process.env.OCR_ENABLED !== "false";
  },
  get maxUploadBytes() {
    const parsed = Number(process.env.MAX_UPLOAD_BYTES);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 5 * 1024 * 1024;
  },
  get maxImageDimension() {
    const parsed = Number(process.env.MAX_IMAGE_DIMENSION);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 6000;
  },
  get maxImagePixels() {
    const parsed = Number(process.env.MAX_IMAGE_PIXELS);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 25_000_000;
  },
  get allowDevSeed() {
    if (process.env.NODE_ENV === "production") {
      return process.env.ALLOW_DEV_SEED === "FORCE_DEV_SEED_IN_PROD";
    }
    return process.env.ALLOW_DEV_SEED !== "false";
  },
  get supabaseUrl() {
    return (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/+$/, "");
  },
  /**
   * Supports both modern `sb_publishable_...` keys and legacy JWT anon keys.
   */
  get supabasePublishableKey() {
    return (
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
      ""
    );
  },
  /**
   * Server-only secret key. Supports both modern `sb_secret_...` keys and legacy service_role JWTs.
   * Never expose via NEXT_PUBLIC_* or import in client components.
   */
  get supabaseSecretKey() {
    if (typeof window !== "undefined") {
      throw new Error("SECURITY VIOLATION: Attempted to read Supabase secret key in browser code.");
    }
    return (
      process.env.SUPABASE_SECRET_KEY?.trim() ||
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
      ""
    );
  },
  get supabaseStorageBucket() {
    return (process.env.SUPABASE_STORAGE_BUCKET || "payment-screenshots").trim();
  },
};

export function getSupabasePublicConfig(): { url: string; key: string } {
  const url = env.supabaseUrl;
  const key = env.supabasePublishableKey;
  if (!url || !key) {
    throw new Error(
      "Supabase public configuration missing. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)."
    );
  }
  return { url, key };
}

export function getSupabaseAdminConfig(): { url: string; secretKey: string } {
  if (typeof window !== "undefined") {
    throw new Error("SECURITY VIOLATION: Supabase admin configuration is server-only.");
  }
  const url = env.supabaseUrl;
  const secretKey = env.supabaseSecretKey;
  if (!url || !secretKey) {
    throw new Error(
      "Supabase server configuration missing. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SECRET_KEY)."
    );
  }
  return { url, secretKey };
}
