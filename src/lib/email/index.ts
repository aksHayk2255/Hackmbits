/**
 * Configurable, Non-Blocking Email Notification Service
 *
 * Providers (controlled via EMAIL_PROVIDER env var):
 *   - "disabled" (default): Safe no-op; never sends real emails in dev/tests.
 *   - "log": Logs structured metadata only (no credentials, no full body).
 *   - "resend": Sends via Resend REST API using RESEND_API_KEY + EMAIL_FROM.
 *
 * Safety Guarantees:
 *   - Server-only: rejects accidental browser imports of API credentials.
 *   - Deduplicates identical notification keys inside a sliding window so
 *     retries cannot spam participants.
 *   - Never throws into registration/payment flows — logs failure status cleanly.
 */
import { env } from "../env";
import {
  renderEmailTemplate,
  type EmailBranding,
  type NotificationTemplateName,
  type TemplatePayloadMap,
} from "./templates";

export interface EmailSendResult {
  sent: boolean;
  skipped: boolean;
  provider: "disabled" | "log" | "resend";
  reason?: string;
  messageId?: string;
}

const DEDUPE_WINDOW_MS = 10 * 60 * 1000;
const recentKeys = new Map<string, number>();

function pruneDedupe(now: number) {
  if (recentKeys.size < 200) return;
  for (const [key, expiresAt] of recentKeys.entries()) {
    if (expiresAt <= now) recentKeys.delete(key);
  }
}

export function resetEmailDedupeCacheForTests() {
  recentKeys.clear();
}

export async function sendNotificationEmail<K extends NotificationTemplateName>(params: {
  to: string;
  template: K;
  branding: EmailBranding;
  data: TemplatePayloadMap[K];
  dedupeKey?: string;
}): Promise<EmailSendResult> {
  const provider = env.emailProvider;
  const recipient = params.to.trim().toLowerCase();

  if (!recipient || !recipient.includes("@") || recipient.endsWith(".invalid")) {
    return {
      sent: false,
      skipped: true,
      provider,
      reason: "invalid_or_placeholder_recipient",
    };
  }

  if (params.dedupeKey) {
    const now = Date.now();
    pruneDedupe(now);
    const prevExpiry = recentKeys.get(params.dedupeKey);
    if (prevExpiry && prevExpiry > now) {
      return {
        sent: false,
        skipped: true,
        provider,
        reason: "duplicate_suppressed",
      };
    }
    recentKeys.set(params.dedupeKey, now + DEDUPE_WINDOW_MS);
  }

  const rendered = renderEmailTemplate(params.template, params.branding, params.data);

  if (provider === "disabled") {
    return {
      sent: false,
      skipped: true,
      provider,
      reason: "email_provider_disabled",
    };
  }

  if (provider === "log") {
    console.info(
      `[email:log] template=${params.template} subject="${rendered.subject}" to_domain=${recipient.split("@")[1] || "unknown"}`
    );
    return { sent: true, skipped: false, provider, messageId: `log-${Date.now()}` };
  }

  // Provider: resend (uses native fetch, zero extra SDK dependency)
  const apiKey = env.resendApiKey;
  const from = env.emailFrom;
  if (!apiKey || !from) {
    console.warn(
      `[email:resend] Missing RESEND_API_KEY or EMAIL_FROM; skipped template=${params.template}`
    );
    return {
      sent: false,
      skipped: true,
      provider,
      reason: "missing_resend_config",
    };
  }

  try {
    const payload: Record<string, unknown> = {
      from,
      to: [recipient],
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    };
    if (env.emailReplyTo) payload.reply_to = env.emailReplyTo;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      console.error(
        `[email:resend] Delivery failed template=${params.template} http=${res.status}`
      );
      return { sent: false, skipped: false, provider, reason: `http_${res.status}` };
    }

    const json = (await res.json().catch(() => ({}))) as { id?: string };
    console.info(
      `[email:resend] Sent template=${params.template} id=${json.id || "ok"}`
    );
    return { sent: true, skipped: false, provider, messageId: json.id };
  } catch (err) {
    console.error(
      `[email:resend] Error sending template=${params.template}:`,
      err instanceof Error ? err.message : "unknown_error"
    );
    return { sent: false, skipped: false, provider, reason: "network_error" };
  }
}

/**
 * Fire-and-forget wrapper that guarantees email delivery failures never
 * break registrations, payment submissions, or admin review transactions.
 */
export async function sendNotificationSafely<K extends NotificationTemplateName>(
  params: Parameters<typeof sendNotificationEmail<K>>[0]
): Promise<EmailSendResult> {
  try {
    return await sendNotificationEmail(params);
  } catch (err) {
    console.error(
      `[email] Unexpected notification failure template=${params.template}:`,
      err instanceof Error ? err.message : "unknown_error"
    );
    return {
      sent: false,
      skipped: true,
      provider: env.emailProvider,
      reason: "unexpected_error",
    };
  }
}
