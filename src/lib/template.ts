import type {
  EventRecord,
  PaymentConfigRecord,
  PlaceholderIssue,
  SettingInputType,
  SiteSetting,
} from "./types";

export interface DefaultSettingDef {
  key: string;
  value: string;
  category: "identity" | "event" | "contact" | "appearance" | "template";
  label: string;
  description: string;
  input_type: SettingInputType;
}

/**
 * Template-First Default Settings.
 * Zero real college, IEDC, hackathon, date, fee, UPI, bank, sponsor, or prize details.
 */
export const DEFAULT_SITE_SETTINGS: DefaultSettingDef[] = [
  // Identity & Branding
  {
    key: "event_name",
    value: "[EVENT_NAME]",
    category: "identity",
    label: "Event Name",
    description: "Primary title displayed in the hero banner, navbar, and page titles.",
    input_type: "text",
  },
  {
    key: "event_tagline",
    value: "[EVENT_TAGLINE]",
    category: "identity",
    label: "Event Tagline",
    description: "Short subtitle shown below the main event name.",
    input_type: "text",
  },
  {
    key: "event_description",
    value:
      "Configure this overview in Admin Dashboard -> Settings to describe your hackathon, innovation challenge, or technical event.",
    category: "identity",
    label: "Event Overview",
    description: "Main summary paragraph shown in the landing page hero/about section.",
    input_type: "textarea",
  },
  {
    key: "college_name",
    value: "[COLLEGE_NAME]",
    category: "identity",
    label: "Institution / College Name",
    description: "Host institution name displayed in headers, footers, and registration forms.",
    input_type: "text",
  },
  {
    key: "iedc_name",
    value: "[IEDC_NAME]",
    category: "identity",
    label: "Organizing Body / IEDC Name",
    description: "Name of the organizing cell, club, or IEDC chapter.",
    input_type: "text",
  },
  {
    key: "hero_badge",
    value: "[EVENT_EDITION_BADGE]",
    category: "identity",
    label: "Hero Badge Text",
    description: "Short pill badge above the main headline (e.g. edition or format label).",
    input_type: "text",
  },

  // Global Event Summary Details
  {
    key: "event_date",
    value: "[EVENT_DATE]",
    category: "event",
    label: "Event Date",
    description: "Primary date label shown across the landing page.",
    input_type: "text",
  },
  {
    key: "event_venue",
    value: "[EVENT_VENUE]",
    category: "event",
    label: "Event Venue",
    description: "Physical campus location or online platform label.",
    input_type: "text",
  },
  {
    key: "registration_fee",
    value: "[REGISTRATION_FEE]",
    category: "event",
    label: "Registration Fee Label",
    description: "Display label for registration fee summary (per-event fees are configured inside each event).",
    input_type: "text",
  },
  {
    key: "team_size",
    value: "[TEAM_SIZE]",
    category: "event",
    label: "Team Size Label",
    description: "Display label for allowed team size summary (enforced numerically per event).",
    input_type: "text",
  },
  {
    key: "prize_pool_label",
    value: "[PRIZE_POOL_AMOUNT]",
    category: "event",
    label: "Prize Pool Summary",
    description: "Optional highlight displayed in the landing page stats strip.",
    input_type: "text",
  },
  {
    key: "registration_deadline_label",
    value: "[REGISTRATION_DEADLINE]",
    category: "event",
    label: "Registration Deadline",
    description: "Displayed registration cutoff label.",
    input_type: "text",
  },

  // Contact & Socials
  {
    key: "contact_email",
    value: "[CONTACT_EMAIL]",
    category: "contact",
    label: "Contact Email",
    description: "Official inquiry email displayed in the footer and support sections.",
    input_type: "email",
  },
  {
    key: "contact_number",
    value: "[CONTACT_NUMBER]",
    category: "contact",
    label: "Contact Phone Number",
    description: "Coordinator phone number for participant inquiries.",
    input_type: "text",
  },
  {
    key: "contact_address",
    value: "[EVENT_VENUE], [COLLEGE_NAME]",
    category: "contact",
    label: "Venue Address",
    description: "Full address displayed in the contact/footer section.",
    input_type: "textarea",
  },
  {
    key: "website_url",
    value: "[WEBSITE_URL]",
    category: "contact",
    label: "Institution / Event Website URL",
    description: "Optional external link displayed in the footer.",
    input_type: "url",
  },
  {
    key: "social_instagram",
    value: "[INSTAGRAM_URL]",
    category: "contact",
    label: "Instagram URL",
    description: "Optional social profile link.",
    input_type: "url",
  },
  {
    key: "social_linkedin",
    value: "[LINKEDIN_URL]",
    category: "contact",
    label: "LinkedIn URL",
    description: "Optional social profile link.",
    input_type: "url",
  },

  // Appearance
  {
    key: "brand_short_code",
    value: "EH",
    category: "appearance",
    label: "Brand Monogram",
    description: "1–3 character emblem displayed next to the event name in the header.",
    input_type: "text",
  },
  {
    key: "accent_color",
    value: "indigo",
    category: "appearance",
    label: "Accent Theme",
    description: "Theme accent key: indigo, emerald, sky, amber, or violet.",
    input_type: "text",
  },
  {
    key: "footer_text",
    value: "Powered by IEDC EventHub — Configurable Event Platform Template.",
    category: "appearance",
    label: "Footer Attribution Text",
    description: "Footer note rendered below the contact block.",
    input_type: "text",
  },

  // Template / Operational Mode
  {
    key: "template_mode",
    value: "true",
    category: "template",
    label: "Template Mode Banner",
    description: "Show a subtle notice when running with placeholder or sample template data.",
    input_type: "boolean",
  },
  {
    key: "global_banner_text",
    value: "",
    category: "template",
    label: "Global Announcement Banner",
    description: "Optional top banner shown on all public pages. Leave empty to hide.",
    input_type: "text",
  },
  {
    key: "registration_enabled_globally",
    value: "true",
    category: "template",
    label: "Allow Public Registrations",
    description: "Master switch to pause or open new team registrations across all events.",
    input_type: "boolean",
  },
  {
    key: "payment_verification_note",
    value:
      "After transferring the registration fee, upload a clear payment screenshot and enter the exact transaction/UTR reference. Organizers will verify your submission manually.",
    category: "template",
    label: "Payment Instructions Note",
    description: "Shown above the manual payment submission form.",
    input_type: "textarea",
  },
];

export const DEFAULT_DUMMY_PAYMENT_CONFIG = {
  label: "[DEFAULT_DUMMY_PAYMENT_CONFIG]",
  upi_id: "[UPI_ID]",
  upi_payee_name: "[IEDC_NAME]",
  bank_account_name: "[BANK_ACCOUNT_NAME]",
  bank_account_number: "[BANK_ACCOUNT_NUMBER]",
  bank_ifsc: "[BANK_IFSC]",
  bank_name: "[BANK_NAME]",
  instructions:
    "TEMPLATE PLACEHOLDER: Configure your official UPI ID and/or bank transfer details in Admin Dashboard -> Payments -> Payment Configuration before going live. Never accept real payments while marked as Dummy/Test.",
  is_dummy: 1,
  active: 1,
};

const PLACEHOLDER_REGEX = /\[[A-Z0-9_]+\]/g;

export function extractPlaceholderTokens(value: string | null | undefined): string[] {
  if (!value) return [];
  const matches = value.match(PLACEHOLDER_REGEX);
  return matches ? Array.from(new Set(matches)) : [];
}

export function isPlaceholderValue(value: string | null | undefined): boolean {
  return extractPlaceholderTokens(value).length > 0;
}

export function settingsToMap(settings: SiteSetting[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const def of DEFAULT_SITE_SETTINGS) {
    map[def.key] = def.value;
  }
  for (const s of settings) {
    map[s.key] = s.value;
  }
  return map;
}

export function getSettingValue(
  settingsMap: Record<string, string>,
  key: string,
  fallback?: string
): string {
  const val = settingsMap[key];
  if (val !== undefined && val.trim() !== "") return val;
  if (fallback !== undefined) return fallback;
  const def = DEFAULT_SITE_SETTINGS.find((d) => d.key === key);
  return def ? def.value : `[${key.toUpperCase()}]`;
}

export function scanPlaceholders(
  settings: SiteSetting[],
  events: EventRecord[],
  paymentConfigs: PaymentConfigRecord[]
): PlaceholderIssue[] {
  const issues: PlaceholderIssue[] = [];

  for (const setting of settings) {
    const tokens = extractPlaceholderTokens(setting.value);
    for (const token of tokens) {
      issues.push({
        source: "setting",
        id: setting.key,
        field: setting.key,
        label: setting.label,
        token,
        editPath: "/admin/settings",
      });
    }
  }

  for (const event of events) {
    const fieldsToCheck: Array<[string, string, string]> = [
      ["title", "Event Title", event.title],
      ["tagline", "Event Tagline", event.tagline],
      ["date_label", "Event Date", event.date_label],
      ["venue", "Event Venue", event.venue],
      ["team_size_label", "Team Size Label", event.team_size_label],
      ["registration_fee_label", "Fee Label", event.registration_fee_label],
      ["rules_json", "Rules", event.rules_json],
      ["schedule_json", "Schedule", event.schedule_json],
      ["prizes_json", "Prizes", event.prizes_json],
      ["sponsors_json", "Sponsors", event.sponsors_json],
    ];
    for (const [field, label, raw] of fieldsToCheck) {
      for (const token of extractPlaceholderTokens(raw)) {
        issues.push({
          source: "event",
          id: String(event.id),
          field,
          label: `${event.title} · ${label}`,
          token,
          editPath: `/admin/events?edit=${event.id}`,
        });
      }
    }
  }

  for (const cfg of paymentConfigs) {
    const fieldsToCheck: Array<[string, string, string]> = [
      ["label", "Config Label", cfg.label],
      ["upi_id", "UPI ID", cfg.upi_id],
      ["upi_payee_name", "Payee Name", cfg.upi_payee_name],
      ["bank_account_name", "Bank Account Name", cfg.bank_account_name],
      ["bank_account_number", "Bank Account Number", cfg.bank_account_number],
      ["bank_ifsc", "Bank IFSC", cfg.bank_ifsc],
    ];
    for (const [field, label, raw] of fieldsToCheck) {
      for (const token of extractPlaceholderTokens(raw)) {
        issues.push({
          source: "payment_config",
          id: String(cfg.id),
          field,
          label: `Payment Config · ${label}`,
          token,
          editPath: "/admin/payments?tab=config",
        });
      }
    }
  }

  return issues;
}

export function getAccentClasses(accent: string) {
  switch (accent) {
    case "emerald":
      return {
        primary: "bg-emerald-600 hover:bg-emerald-500 text-white",
        primarySoft: "bg-emerald-50 text-emerald-700 border-emerald-200",
        text: "text-emerald-600",
        ring: "focus:ring-emerald-500",
        gradient: "from-emerald-600 to-teal-500",
        badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
      };
    case "sky":
      return {
        primary: "bg-sky-600 hover:bg-sky-500 text-white",
        primarySoft: "bg-sky-50 text-sky-700 border-sky-200",
        text: "text-sky-600",
        ring: "focus:ring-sky-500",
        gradient: "from-sky-600 to-cyan-500",
        badge: "bg-sky-500/15 text-sky-300 border-sky-500/30",
      };
    case "amber":
      return {
        primary: "bg-amber-600 hover:bg-amber-500 text-white",
        primarySoft: "bg-amber-50 text-amber-800 border-amber-200",
        text: "text-amber-600",
        ring: "focus:ring-amber-500",
        gradient: "from-amber-600 to-orange-500",
        badge: "bg-amber-500/15 text-amber-300 border-amber-500/30",
      };
    case "violet":
      return {
        primary: "bg-violet-600 hover:bg-violet-500 text-white",
        primarySoft: "bg-violet-50 text-violet-700 border-violet-200",
        text: "text-violet-600",
        ring: "focus:ring-violet-500",
        gradient: "from-violet-600 to-purple-500",
        badge: "bg-violet-500/15 text-violet-300 border-violet-500/30",
      };
    default:
      return {
        primary: "bg-indigo-600 hover:bg-indigo-500 text-white",
        primarySoft: "bg-indigo-50 text-indigo-700 border-indigo-200",
        text: "text-indigo-600",
        ring: "focus:ring-indigo-500",
        gradient: "from-indigo-600 to-violet-500",
        badge: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
      };
  }
}
