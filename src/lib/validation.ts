import { z } from "zod";
import type { EntityId } from "./types";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const entityIdSchema = z
  .union([z.number().int().positive(), z.string().trim().min(1)])
  .transform((val, ctx): EntityId => {
    if (typeof val === "number") {
      if (Number.isInteger(val) && val > 0) return val;
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Invalid entity ID." });
      return z.NEVER;
    }
    if (/^\d+$/.test(val)) {
      const n = Number(val);
      if (Number.isInteger(n) && n > 0) return n;
    }
    if (UUID_REGEX.test(val)) return val.toLowerCase();
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Invalid entity ID." });
    return z.NEVER;
  });

export function parseEntityId(raw: string | number | null | undefined): EntityId | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") {
    return Number.isInteger(raw) && raw > 0 ? raw : null;
  }
  const trimmed = raw.trim();
  if (/^\d+$/.test(trimmed)) {
    const n = Number(trimmed);
    return Number.isInteger(n) && n > 0 ? n : null;
  }
  if (UUID_REGEX.test(trimmed)) return trimmed.toLowerCase();
  return null;
}

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

export const setupAdminSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required.").max(120),
  email: z.string().trim().email("Enter a valid email address."),
  password: z
    .string()
    .min(10, "Password must be at least 10 characters long.")
    .max(128),
});

export const createAdminUserSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  role: z.enum(["super_admin", "organizer", "verifier"]),
  password: z.string().min(10).max(128),
});

export const updateSettingsSchema = z.object({
  settings: z.record(z.string(), z.string().max(4000)),
});

const ruleSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(1500),
});

const scheduleItemSchema = z.object({
  day: z.string().trim().max(80),
  time: z.string().trim().max(80),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(1000).default(""),
  location: z.string().trim().max(160).optional(),
});

const prizeSchema = z.object({
  rank: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(160),
  amount: z.string().trim().max(120),
  description: z.string().trim().max(600).optional(),
});

const sponsorSchema = z.object({
  name: z.string().trim().min(1).max(160),
  tier: z.string().trim().max(80).default("Partner"),
  website: z.string().trim().max(300).optional(),
  logo_url: z.string().trim().max(500).optional(),
});

const trackSchema = z.object({
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(1000).default(""),
});

const faqSchema = z.object({
  question: z.string().trim().min(1).max(300),
  answer: z.string().trim().min(1).max(2000),
});

export const eventSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .min(2)
      .max(90)
      .regex(/^[a-z0-9-]+$/, "Slug may contain only lowercase letters, numbers, and hyphens."),
    title: z.string().trim().min(2).max(200),
    tagline: z.string().trim().max(300).default(""),
    description: z.string().trim().max(6000).default(""),
    category: z.string().trim().min(1).max(80).default("Hackathon"),
    status: z.enum(["draft", "published", "closed", "archived"]).default("draft"),
    date_label: z.string().trim().max(160).default("[EVENT_DATE]"),
    start_at: z.string().trim().nullable().optional(),
    end_at: z.string().trim().nullable().optional(),
    venue: z.string().trim().max(240).default("[EVENT_VENUE]"),
    mode: z.string().trim().max(60).default("Offline"),
    team_size_min: z.coerce.number().int().min(1).max(20).default(1),
    team_size_max: z.coerce.number().int().min(1).max(20).default(4),
    team_size_label: z.string().trim().max(100).default("[TEAM_SIZE]"),
    registration_fee: z.coerce.number().min(0).max(100000).default(0),
    registration_fee_label: z.string().trim().max(100).default("[REGISTRATION_FEE]"),
    max_teams: z.coerce.number().int().min(1).max(10000).default(100),
    registration_open: z.boolean().default(true),
    is_featured: z.boolean().default(false),
    rules: z.array(ruleSchema).default([]),
    schedule: z.array(scheduleItemSchema).default([]),
    prizes: z.array(prizeSchema).default([]),
    sponsors: z.array(sponsorSchema).default([]),
    tracks: z.array(trackSchema).default([]),
    faqs: z.array(faqSchema).default([]),
  })
  .refine((data) => data.team_size_max >= data.team_size_min, {
    message: "Maximum team size must be greater than or equal to minimum team size.",
    path: ["team_size_max"],
  });

export const announcementSchema = z.object({
  event_id: entityIdSchema.nullable().optional(),
  title: z.string().trim().min(2).max(200),
  body: z.string().trim().min(2).max(4000),
  priority: z.enum(["info", "important", "urgent"]).default("info"),
  published: z.boolean().default(true),
  pinned: z.boolean().default(false),
});

export const participantInputSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required.").max(120),
  email: z.string().trim().email("Enter a valid email address.").max(180),
  phone: z.string().trim().min(7, "Enter a valid phone number.").max(24),
  institution: z.string().trim().min(2, "Institution is required.").max(200),
  department: z.string().trim().max(120).default(""),
  year_of_study: z.string().trim().max(40).default(""),
});

export const registrationSchema = z.object({
  event_id: entityIdSchema.optional(),
  team_name: z.string().trim().min(2, "Team name is required.").max(120),
  institution: z.string().trim().min(2, "Institution is required.").max(200),
  track: z.string().trim().max(160).default(""),
  members: z.array(participantInputSchema).min(1, "At least one participant is required.").max(20),
});

export const paymentConfigSchema = z.object({
  id: entityIdSchema.optional(),
  event_id: entityIdSchema.nullable().optional(),
  label: z.string().trim().min(2).max(160),
  upi_id: z.string().trim().max(160),
  upi_payee_name: z.string().trim().max(160),
  bank_account_name: z.string().trim().max(160).default(""),
  bank_account_number: z.string().trim().max(80).default(""),
  bank_ifsc: z.string().trim().max(40).default(""),
  bank_name: z.string().trim().max(160).default(""),
  instructions: z.string().trim().max(2000).default(""),
  is_dummy: z.boolean().default(true),
  active: z.boolean().default(true),
});

export const paymentReviewSchema = z.object({
  verification_status: z.enum(["approved", "rejected", "flagged", "pending"]),
  admin_notes: z.string().trim().max(1000).default(""),
});

export const statusLookupSchema = z.object({
  registration_code: z.string().trim().min(4).max(40),
  leader_email: z.string().trim().email(),
});

export const registrationStatusUpdateSchema = z.object({
  status: z.enum([
    "draft",
    "pending_payment",
    "payment_submitted",
    "verified",
    "rejected",
    "waitlisted",
    "cancelled",
  ]),
  notes: z.string().trim().max(1000).default(""),
});

export const registrationDecisionSchema = z.object({
  decision: z.enum(["approved", "declined"]),
  reason: z.string().trim().max(1000).default(""),
});
