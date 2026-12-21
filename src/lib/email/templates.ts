/**
 * Reusable HTML-escaped Email Notification Templates (Template-First)
 *
 * Covers all 9 notification workflows without hardcoding any college,
 * event, sponsor, UPI, or bank information.
 */

export type NotificationTemplateName =
  | "registration_confirmation"
  | "payment_submission_received"
  | "payment_approved"
  | "payment_rejected"
  | "payment_resubmission_requested"
  | "event_announcement"
  | "schedule_change"
  | "registration_reminder"
  | "admin_invitation";

export interface EmailBranding {
  eventName: string;
  collegeName?: string;
  iedcName?: string;
  contactEmail?: string;
  baseUrl?: string;
}

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

function escapeHtml(raw: string): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function wrapLayout(
  branding: EmailBranding,
  heading: string,
  bodyHtml: string,
  bodyText: string,
  subject: string
): RenderedEmail {
  const brandTitle = branding.eventName || "[EVENT_NAME]";
  const orgLine = [branding.iedcName, branding.collegeName].filter(Boolean).join(" · ");
  const supportLine = branding.contactEmail ? `Questions? Contact ${branding.contactEmail}` : "";

  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <div style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <div style="background:#312e81;color:#ffffff;padding:20px 24px;">
      <div style="font-size:16px;font-weight:700;">${escapeHtml(brandTitle)}</div>
      ${orgLine ? `<div style="font-size:12px;opacity:0.85;margin-top:4px;">${escapeHtml(orgLine)}</div>` : ""}
    </div>
    <div style="padding:24px;">
      <h1 style="margin:0 0 12px;font-size:18px;color:#0f172a;">${escapeHtml(heading)}</h1>
      <div style="font-size:14px;line-height:1.6;color:#334155;">${bodyHtml}</div>
    </div>
    <div style="padding:14px 24px;background:#f1f5f9;font-size:12px;color:#64748b;border-top:1px solid #e2e8f0;">
      ${supportLine ? `<div>${escapeHtml(supportLine)}</div>` : ""}
      <div>Powered by IEDC EventHub — Configurable Event Platform Template</div>
    </div>
  </div>
</body>
</html>`;

  const text = [
    brandTitle,
    orgLine,
    "",
    heading,
    "---",
    bodyText,
    "",
    supportLine,
  ]
    .filter((line) => line !== undefined)
    .join("\n")
    .trim();

  return { subject, text, html };
}

export interface TemplatePayloadMap {
  registration_confirmation: {
    teamName: string;
    registrationCode: string;
    amountDue: number;
    paymentRequired: boolean;
  };
  payment_submission_received: {
    teamName: string;
    registrationCode: string;
    transactionRef: string;
    amountClaimed: number;
  };
  payment_approved: {
    teamName: string;
    registrationCode: string;
    transactionRef?: string;
  };
  payment_rejected: {
    teamName: string;
    registrationCode: string;
    reason: string;
  };
  payment_resubmission_requested: {
    teamName: string;
    registrationCode: string;
    reason: string;
  };
  event_announcement: {
    title: string;
    body: string;
  };
  schedule_change: {
    title: string;
    summary: string;
  };
  registration_reminder: {
    teamName: string;
    registrationCode: string;
    deadlineLabel?: string;
  };
  admin_invitation: {
    fullName: string;
    role: string;
    loginUrl?: string;
  };
}

export function renderEmailTemplate<K extends NotificationTemplateName>(
  template: K,
  branding: EmailBranding,
  data: TemplatePayloadMap[K]
): RenderedEmail {
  const name = branding.eventName || "[EVENT_NAME]";
  const statusUrl = branding.baseUrl ? `${branding.baseUrl.replace(/\/+$/, "")}/status` : "/status";

  switch (template) {
    case "registration_confirmation": {
      const p = data as TemplatePayloadMap["registration_confirmation"];
      const payNote = p.paymentRequired
        ? `Please complete your registration fee of INR ${p.amountDue} and submit payment proof via ${statusUrl}.`
        : "No payment is required. Your registration is verified.";
      return wrapLayout(
        branding,
        "Registration Confirmed",
        `<p>Team <strong>${escapeHtml(p.teamName)}</strong> has been registered for <strong>${escapeHtml(name)}</strong>.</p>
         <p>Registration Code: <code style="background:#f1f5f9;padding:2px 6px;border-radius:4px;font-weight:700;">${escapeHtml(p.registrationCode)}</code></p>
         <p>${escapeHtml(payNote)}</p>`,
        `Team ${p.teamName} is registered for ${name}.\nRegistration Code: ${p.registrationCode}\n${payNote}`,
        `[${name}] Registration Received — ${p.registrationCode}`
      );
    }
    case "payment_submission_received": {
      const p = data as TemplatePayloadMap["payment_submission_received"];
      return wrapLayout(
        branding,
        "Payment Proof Received",
        `<p>We received a payment submission for team <strong>${escapeHtml(p.teamName)}</strong> (<code>${escapeHtml(p.registrationCode)}</code>).</p>
         <p>Transaction Ref: <strong>${escapeHtml(p.transactionRef)}</strong><br/>Amount Claimed: <strong>INR ${escapeHtml(String(p.amountClaimed))}</strong></p>
         <p>Our organizers will verify the transaction manually. OCR checks assist review only and do not auto-approve payments.</p>`,
        `Payment proof received for ${p.teamName} (${p.registrationCode}).\nRef: ${p.transactionRef}\nAmount: INR ${p.amountClaimed}\nAn organizer will verify your transaction manually.`,
        `[${name}] Payment Proof Received — ${p.registrationCode}`
      );
    }
    case "payment_approved": {
      const p = data as TemplatePayloadMap["payment_approved"];
      return wrapLayout(
        branding,
        "Payment Verified",
        `<p>Great news! Payment for team <strong>${escapeHtml(p.teamName)}</strong> (<code>${escapeHtml(p.registrationCode)}</code>) has been verified.</p>
         ${p.transactionRef ? `<p>Reference: <strong>${escapeHtml(p.transactionRef)}</strong></p>` : ""}
         <p>You can view your confirmation details anytime at <a href="${escapeHtml(statusUrl)}">${escapeHtml(statusUrl)}</a>.</p>`,
        `Payment verified for ${p.teamName} (${p.registrationCode}).\nStatus portal: ${statusUrl}`,
        `[${name}] Payment Verified — ${p.registrationCode}`
      );
    }
    case "payment_rejected": {
      const p = data as TemplatePayloadMap["payment_rejected"];
      return wrapLayout(
        branding,
        "Payment Verification Update",
        `<p>Your payment submission for team <strong>${escapeHtml(p.teamName)}</strong> (<code>${escapeHtml(p.registrationCode)}</code>) could not be verified.</p>
         <p><strong>Reason:</strong> ${escapeHtml(p.reason)}</p>
         <p>You may resubmit corrected payment proof via <a href="${escapeHtml(statusUrl)}">${escapeHtml(statusUrl)}</a>.</p>`,
        `Payment could not be verified for ${p.teamName} (${p.registrationCode}).\nReason: ${p.reason}\nResubmit at: ${statusUrl}`,
        `[${name}] Payment Action Required — ${p.registrationCode}`
      );
    }
    case "payment_resubmission_requested": {
      const p = data as TemplatePayloadMap["payment_resubmission_requested"];
      return wrapLayout(
        branding,
        "Payment Resubmission Requested",
        `<p>Please resubmit a clearer payment proof for team <strong>${escapeHtml(p.teamName)}</strong> (<code>${escapeHtml(p.registrationCode)}</code>).</p>
         <p><strong>Details:</strong> ${escapeHtml(p.reason)}</p>
         <p>Upload your updated proof at <a href="${escapeHtml(statusUrl)}">${escapeHtml(statusUrl)}</a>.</p>`,
        `Resubmission requested for ${p.teamName} (${p.registrationCode}).\nDetails: ${p.reason}\nUpload at: ${statusUrl}`,
        `[${name}] Resubmission Requested — ${p.registrationCode}`
      );
    }
    case "event_announcement": {
      const p = data as TemplatePayloadMap["event_announcement"];
      return wrapLayout(
        branding,
        p.title,
        `<p style="white-space:pre-line;">${escapeHtml(p.body)}</p>`,
        `${p.title}\n\n${p.body}`,
        `[${name}] Announcement: ${p.title}`
      );
    }
    case "schedule_change": {
      const p = data as TemplatePayloadMap["schedule_change"];
      return wrapLayout(
        branding,
        `Schedule Update: ${p.title}`,
        `<p style="white-space:pre-line;">${escapeHtml(p.summary)}</p>`,
        `Schedule Update: ${p.title}\n\n${p.summary}`,
        `[${name}] Schedule Update — ${p.title}`
      );
    }
    case "registration_reminder": {
      const p = data as TemplatePayloadMap["registration_reminder"];
      const dl = p.deadlineLabel ? ` before ${p.deadlineLabel}` : "";
      return wrapLayout(
        branding,
        "Complete Your Registration",
        `<p>This is a friendly reminder for team <strong>${escapeHtml(p.teamName)}</strong> (<code>${escapeHtml(p.registrationCode)}</code>) to complete pending steps${escapeHtml(dl)}.</p>
         <p>Check your status at <a href="${escapeHtml(statusUrl)}">${escapeHtml(statusUrl)}</a>.</p>`,
        `Reminder for ${p.teamName} (${p.registrationCode}): complete pending steps${dl}.\nStatus: ${statusUrl}`,
        `[${name}] Reminder — ${p.registrationCode}`
      );
    }
    case "admin_invitation": {
      const p = data as TemplatePayloadMap["admin_invitation"];
      const loginUrl = p.loginUrl || `${branding.baseUrl || ""}/admin/login`;
      return wrapLayout(
        branding,
        "Administrator Access Granted",
        `<p>Hello <strong>${escapeHtml(p.fullName)}</strong>,</p>
         <p>You have been granted <strong>${escapeHtml(p.role)}</strong> access to <strong>${escapeHtml(name)}</strong>.</p>
         <p>Sign in securely at <a href="${escapeHtml(loginUrl)}">${escapeHtml(loginUrl)}</a>.</p>`,
        `Hello ${p.fullName}, you have been granted ${p.role} access to ${name}.\nSign in at: ${loginUrl}`,
        `[${name}] Admin Access Granted`
      );
    }
  }
}
