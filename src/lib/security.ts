import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { getDataLayer } from "./data";
import { env } from "./env";

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hexHash, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function sha256Hex(input: string | Buffer): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

export function generateCode(prefix: string, length = 6): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // unambiguous chars
  const randomBytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += alphabet[randomBytes[i] % alphabet.length];
  }
  return `${prefix}-${out}`;
}

/**
 * Extracts client IP safely without unconditionally trusting spoofable X-Forwarded-For.
 * Enable TRUST_PROXY=true ONLY when running behind a reverse proxy that overwrites
 * proxy forwarding headers.
 */
export function getClientIp(req: Request | NextRequest): string {
  if (env.trustProxy) {
    const realIp = req.headers.get("x-real-ip")?.trim();
    if (realIp) return realIp.slice(0, 64);
    const forwarded = req.headers.get("x-forwarded-for");
    if (forwarded) {
      const hops = forwarded
        .split(",")
        .map((h) => h.trim())
        .filter(Boolean);
      if (hops.length > 0) return hops[0].slice(0, 64);
    }
  }
  const cfIp = req.headers.get("cf-connecting-ip")?.trim();
  if (cfIp && env.trustProxy) return cfIp.slice(0, 64);
  return req.headers.get("x-real-ip")?.trim().slice(0, 64) || "127.0.0.1";
}

/**
 * Strict CSRF Origin & Fetch Metadata check on state-changing API routes.
 * - Blocks `Sec-Fetch-Site: cross-site`.
 * - When `Origin` is present, requires exact host match with request `Host` or `APP_BASE_URL`.
 * - In production, browser-less requests without `Origin` are allowed only when no `Sec-Fetch-Site`
 *   cross-site indicator is present; optional `STRICT_CSRF_REQUIRE_ORIGIN=true` can reject them too.
 */
export function verifyCsrfOrigin(req: Request | NextRequest): boolean {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return true;

  const fetchSite = (req.headers.get("sec-fetch-site") || "").toLowerCase();
  if (fetchSite === "cross-site") return false;

  const origin = req.headers.get("origin");
  if (!origin) {
    if (process.env.STRICT_CSRF_REQUIRE_ORIGIN === "true") return false;
    return true;
  }

  try {
    const originHost = new URL(origin).host.toLowerCase();
    const requestHost = (
      (env.trustProxy ? req.headers.get("x-forwarded-host") : null) ||
      req.headers.get("host") ||
      ""
    )
      .split(",")[0]
      .trim()
      .toLowerCase();

    if (requestHost && originHost === requestHost) return true;

    const appBase = process.env.APP_BASE_URL;
    if (appBase) {
      const configuredHost = new URL(appBase).host.toLowerCase();
      if (originHost === configuredHost) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function checkRateLimit(
  key: string,
  maxRequests: number,
  windowSeconds: number
): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }> {
  return getDataLayer().system.checkRateLimit(key, maxRequests, windowSeconds);
}

/**
 * Neutralize spreadsheet formula injection in CSV exports.
 */
export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
