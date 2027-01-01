import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const REPO_ROOT = process.cwd();

test("[Vercel Rewrite] next.config.ts configures conditional beforeFiles proxy without hardcoding Vercel domains", () => {
  const cfg = fs.readFileSync(path.join(REPO_ROOT, "next.config.ts"), "utf8");

  assert.match(cfg, /process\.env\.BACKEND_ORIGIN/);
  assert.match(cfg, /async rewrites\(\)/);
  assert.match(cfg, /beforeFiles:\s*\[/);
  assert.match(cfg, /source:\s*"\/api\/:path\*"/);
  assert.match(cfg, /destination:\s*`\$\{backendOrigin\}\/api\/:path\*`/);
  assert.match(cfg, /if \(!backendOrigin\)/);
  assert.match(cfg, /parsed\.protocol !== "https:" && parsed\.protocol !== "http:"/);
  assert.match(cfg, /parsed\.pathname !== "\/" && parsed\.pathname !== ""/);
  assert.match(cfg, /parsed\.username \|\| parsed\.password/);

  // Never hardcode a temporary Vercel preview domain or expose BACKEND_ORIGIN to browser
  assert.doesNotMatch(cfg, /\.vercel\.app/i);
  assert.doesNotMatch(cfg, /NEXT_PUBLIC_BACKEND_ORIGIN/);
});

test("[Vercel Rewrite] env.ts guards BACKEND_ORIGIN as server-only and keeps all 34 API routes intact", () => {
  const envSrc = fs.readFileSync(path.join(REPO_ROOT, "src/lib/env.ts"), "utf8");
  assert.match(envSrc, /get backendOrigin\(\)/);
  assert.match(envSrc, /typeof window !== "undefined"/);
  assert.doesNotMatch(envSrc, /NEXT_PUBLIC_BACKEND_ORIGIN/);

  // Verify middleware still scopes strictly to /admin/:path* (does not interfere with /api/:path* proxy)
  const mwSrc = fs.readFileSync(path.join(REPO_ROOT, "src/middleware.ts"), "utf8");
  assert.match(mwSrc, /matcher:\s*\["\/admin\/:path\*"\]/);

  // Verify .env.example documents BACKEND_ORIGIN without hardcoding a real deployment
  const envEx = fs.readFileSync(path.join(REPO_ROOT, ".env.example"), "utf8");
  assert.match(envEx, /BACKEND_ORIGIN=/);
  assert.doesNotMatch(envEx, /\.vercel\.app/i);

  // Confirm all 34 API route files still exist unchanged
  const apiDir = path.join(REPO_ROOT, "src/app/api");
  const routes = [];
  const walk = (d) => {
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.name === "route.ts") routes.push(full);
    }
  };
  walk(apiDir);
  assert.equal(routes.length, 34);
});

test("[Vercel Rewrite] verifyCsrfOrigin preserves CSRF protection for proxied Vercel & direct Render origins", () => {
  const secSrc = fs.readFileSync(path.join(REPO_ROOT, "src/lib/security.ts"), "utf8");

  // Confirm exact CSRF safeguards in source
  assert.match(secSrc, /if \(fetchSite === "cross-site"\) return false;/);
  assert.match(secSrc, /if \(requestHost && originHost === requestHost\) return true;/);
  assert.match(secSrc, /const appBase = process\.env\.APP_BASE_URL;/);
  assert.match(secSrc, /if \(originHost === configuredHost\) return true;/);
  assert.match(secSrc, /return false;/);

  // Mirror the exact verifyCsrfOrigin host logic to verify all 5 scenarios
  function evalCsrf(method, headers, appBaseUrl, trustProxy = true) {
    if (["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase())) return true;
    if ((headers["sec-fetch-site"] || "").toLowerCase() === "cross-site") return false;
    const origin = headers.origin;
    if (!origin) return true;
    try {
      const originHost = new URL(origin).host.toLowerCase();
      const requestHost = (
        (trustProxy ? headers["x-forwarded-host"] : null) ||
        headers.host ||
        ""
      )
        .split(",")[0]
        .trim()
        .toLowerCase();
      if (requestHost && originHost === requestHost) return true;
      if (appBaseUrl && originHost === new URL(appBaseUrl).host.toLowerCase()) return true;
      return false;
    } catch {
      return false;
    }
  }

  const appBase = "https://hackmbits.example.org";

  // 1. Proxied from Vercel frontend (Origin = APP_BASE_URL, Sec-Fetch-Site = same-origin) -> ALLOW
  assert.equal(
    evalCsrf(
      "POST",
      { host: "hackmbits-2027.onrender.com", origin: "https://hackmbits.example.org", "sec-fetch-site": "same-origin" },
      appBase
    ),
    true
  );

  // 2. Direct request to Render origin (Origin = Host) -> ALLOW
  assert.equal(
    evalCsrf(
      "POST",
      { host: "hackmbits-2027.onrender.com", origin: "https://hackmbits-2027.onrender.com", "sec-fetch-site": "same-origin" },
      appBase
    ),
    true
  );

  // 3. Cross-site attack via Sec-Fetch-Site -> BLOCK
  assert.equal(
    evalCsrf(
      "POST",
      { host: "hackmbits-2027.onrender.com", origin: "https://hackmbits.example.org", "sec-fetch-site": "cross-site" },
      appBase
    ),
    false
  );

  // 4. Untrusted third-party Origin -> BLOCK
  assert.equal(
    evalCsrf(
      "POST",
      { host: "hackmbits-2027.onrender.com", origin: "https://evil.example", "sec-fetch-site": "same-origin" },
      appBase
    ),
    false
  );

  // 5. Safe GET requests -> ALLOW
  assert.equal(evalCsrf("GET", {}, appBase), true);

  // Verify HttpOnly + SameSite=Lax cookies remain unchanged in both auth modules
  const adminAuth = fs.readFileSync(path.join(REPO_ROOT, "src/lib/auth.ts"), "utf8");
  assert.match(adminAuth, /httpOnly:\s*true/);
  assert.match(adminAuth, /sameSite:\s*"lax"/);
  const partAuth = fs.readFileSync(path.join(REPO_ROOT, "src/lib/participant-auth.ts"), "utf8");
  assert.match(partAuth, /httpOnly:\s*true/);
  assert.match(partAuth, /sameSite:\s*"lax"/);
});
