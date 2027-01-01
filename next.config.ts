import type { NextConfig } from "next";

const supabaseOrigin = (() => {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!raw) return "";
  try {
    return new URL(raw).origin;
  } catch {
    return "";
  }
})();

/**
 * Optional server-only backend origin for frontend-only deployments (e.g. Vercel).
 * When set, all `/api/:path*` requests are internally proxied via Next.js `beforeFiles`
 * rewrites (NO redirect; preserves HTTP methods, bodies, query strings, and cookies).
 * When unset (local dev and standalone Render), local API routes handle requests normally.
 */
const backendOrigin = (() => {
  const raw = process.env.BACKEND_ORIGIN?.trim();
  if (!raw) return "";
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error("Invalid BACKEND_ORIGIN: must be a valid http(s) origin URL.");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Invalid BACKEND_ORIGIN: only http:// and https:// origins are allowed.");
  }
  if (parsed.username || parsed.password) {
    throw new Error("Invalid BACKEND_ORIGIN: credentials are not allowed in origin URL.");
  }
  if (parsed.pathname !== "/" && parsed.pathname !== "") {
    throw new Error("Invalid BACKEND_ORIGIN: must be an origin without a path suffix.");
  }
  if (parsed.search || parsed.hash) {
    throw new Error("Invalid BACKEND_ORIGIN: query strings and hashes are not allowed.");
  }
  return parsed.origin;
})();

const isProd = process.env.NODE_ENV === "production";

const cspDirectives = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' https://cdn.jsdelivr.net",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  `img-src 'self' data: blob:${supabaseOrigin ? ` ${supabaseOrigin}` : ""}`,
  "font-src 'self' data: https://fonts.gstatic.com",
  `connect-src 'self'${supabaseOrigin ? ` ${supabaseOrigin}` : ""} https://cdn.jsdelivr.net https://tessdata.projectnaptha.com`,
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["qrcode"],
  async rewrites() {
    if (!backendOrigin) {
      return { beforeFiles: [], afterFiles: [], fallback: [] };
    }
    return {
      // beforeFiles is required so /api/:path* proxies to BACKEND_ORIGIN
      // even though local src/app/api/** route handlers remain in the repo.
      beforeFiles: [
        {
          source: "/api/:path*",
          destination: `${backendOrigin}/api/:path*`,
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async headers() {
    const baseHeaders = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-XSS-Protection", value: "1; mode=block" },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=(), payment=()",
      },
      { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
      { key: "Content-Security-Policy", value: cspDirectives },
    ];

    if (isProd) {
      baseHeaders.push({
        key: "Strict-Transport-Security",
        value: "max-age=31536000; includeSubDomains",
      });
    }

    return [
      {
        source: "/(.*)",
        headers: baseHeaders,
      },
    ];
  },
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.externals = config.externals || [];
      config.externals.push("node:sqlite");
    }
    return config;
  },
};

export default nextConfig;
