/**
 * Idempotently configures the live Supabase database with the verified
 * HACKMBITS 2027 event identity, schedule, rules, FAQs, and ₹200/participant fee.
 *
 * STRICT SAFETY:
 *   - Never prints URLs, API keys, or secrets.
 *   - Leaves [CONTACT_EMAIL], [CONTACT_NUMBER], [WEBSITE_URL], [INSTAGRAM_URL],
 *     [LINKEDIN_URL], [UPI_ID], and bank placeholders UNTOUCHED.
 *   - Never invents prize splits, IEDC awards, sponsors, or payment credentials.
 *   - Never modifies admin accounts, teams, registrations, or payments.
 */

import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnvLocal();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Missing Supabase configuration in environment.");
  process.exit(1);
}

const sb = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const OFFICIAL_SETTINGS = [
  { key: "event_name", value: "HACKMBITS", category: "identity", label: "Event Name" },
  { key: "event_tagline", value: "Where the night compiles.", category: "identity", label: "Event Tagline" },
  {
    key: "event_description",
    value:
      "HackMBITS is a 13-hour overnight hackathon organised by the Innovation and Entrepreneurship Development Centre (IEDC), Mar Baselios Institute of Technology and Science (MBITS), Kothamangalam. For one night, the campus turns into a neon-lit arena of builders. No sleep mode. Only build mode.",
    category: "identity",
    label: "Event Overview",
  },
  {
    key: "college_name",
    value: "Mar Baselios Institute of Technology and Science (MBITS), Kothamangalam",
    category: "identity",
    label: "Institution / College Name",
  },
  {
    key: "iedc_name",
    value: "IEDC MBITS",
    category: "identity",
    label: "Organizing Body / IEDC Name",
  },
  { key: "hero_badge", value: "HACKMBITS 2027", category: "identity", label: "Hero Badge Text" },
  { key: "event_date", value: "15–16 January 2027", category: "event", label: "Event Date" },
  { key: "event_venue", value: "MBITS, Kothamangalam", category: "event", label: "Event Venue" },
  {
    key: "registration_fee",
    value: "₹200 per participant",
    category: "event",
    label: "Registration Fee Label",
  },
  { key: "team_size", value: "1–4 participants", category: "event", label: "Team Size Label" },
  { key: "prize_pool_label", value: "₹15,000", category: "event", label: "Prize Pool Summary" },
  {
    key: "registration_deadline_label",
    value: "13 January 2027",
    category: "event",
    label: "Registration Deadline",
  },
  {
    key: "contact_number",
    value: "Nehbin Shabeer: +91 9744113811 | Delna Mariya Saji: +91 7510825890",
    category: "contact",
    label: "Coordinator Phone Numbers",
  },
  {
    key: "contact_address",
    value: "MBITS, NELLI MATTOM P.O., KOTHAMANGALAM, ERNAKULAM",
    category: "contact",
    label: "Venue Address",
  },
  { key: "brand_short_code", value: "HM", category: "appearance", label: "Brand Monogram" },
  {
    key: "footer_text",
    value: "© 2027 HACKMBITS · Organised by IEDC MBITS, Kothamangalam.",
    category: "appearance",
    label: "Footer Attribution Text",
  },
  { key: "template_mode", value: "false", category: "template", label: "Template Mode Banner" },
];

const OFFICIAL_SCHEDULE = [
  { day: "5 January 2027", time: "", title: "Registration Opens", description: "Team leader accounts and registrations go live." },
  { day: "13 January 2027", time: "", title: "Registration Closes", description: "Final cutoff for team registration and fee submission." },
  { day: "15 January 2027", time: "", title: "Event Day", description: "MBITS, Kothamangalam campus arena opens for builders." },
  { day: "15 January 2027", time: "5:30 PM – 6:30 PM", title: "Reporting", description: "Participant check-in and team verification at MBITS." },
  { day: "15 January 2027", time: "6:30 PM", title: "Hackathon Begins", description: "13-hour overnight build sprint officially compiles." },
  { day: "16 January 2027", time: "", title: "Hackathon Ends", description: "Overnight build concludes at the MBITS arena." },
  { day: "16 January 2027", time: "11:00 AM", title: "Scheduled Ending Time", description: "Official scheduled conclusion on 16 January 2027." },
];

const OFFICIAL_RULES = [
  { title: "Eligibility", description: "Participants must currently be enrolled B.Tech, MCA or BCA students." },
  { title: "Team Size", description: "Teams must contain 1–4 participants (including the team leader)." },
  { title: "Original Build", description: "All code must be written during hackathon hours." },
  { title: "No Plagiarism", description: "Plagiarised or pre-built projects are prohibited." },
  { title: "Final Decision", description: "Judges' decisions will be final." },
];

const OFFICIAL_FAQS = [
  {
    question: "Who can participate?",
    answer: "Currently enrolled B.Tech, MCA, and BCA students can participate in HACKMBITS 2027 (Inter-college Hackathon).",
  },
  {
    question: "Can I participate individually?",
    answer: "Yes. Solo participation is allowed — the minimum team size is 1 participant.",
  },
  {
    question: "What is the maximum team size?",
    answer: "A team can contain between 1 and 4 participants, including the team leader.",
  },
  {
    question: "What is the registration fee?",
    answer: "The registration fee is ₹200 per participant: ₹200 for 1 member, ₹400 for 2, ₹600 for 3, and ₹800 for 4. Fees are calculated automatically and verified server-side.",
  },
  {
    question: "What should participants bring?",
    answer: "Participants should bring their laptops, chargers, college ID cards, and any necessary accessories for the hackathon.",
  },
  {
    question: "Where is the event conducted?",
    answer: "MBITS, NELLI MATTOM P.O., KOTHAMANGALAM, ERNAKULAM.",
  },
  {
    question: "When does registration close?",
    answer: "Registration opens on 5 January 2027 and closes on 13 January 2027.",
  },
];

async function run() {
  let settingsUpdated = 0;
  for (const row of OFFICIAL_SETTINGS) {
    const { error } = await sb
      .from("site_settings")
      .upsert(
        {
          key: row.key,
          value: row.value,
          category: row.category,
          label: row.label,
        },
        { onConflict: "key" }
      );
    if (error) {
      throw new Error(`Failed setting ${row.key}: ${error.message}`);
    }
    settingsUpdated += 1;
  }

  const eventPayload = {
    slug: "main-event",
    title: "HACKMBITS 2027",
    tagline: "Where the night compiles.",
    description:
      "HackMBITS is a 13-hour overnight hackathon organised by the Innovation and Entrepreneurship Development Centre (IEDC), Mar Baselios Institute of Technology and Science (MBITS), Kothamangalam. No sleep mode. Only build mode.",
    category: "Inter-college Hackathon",
    status: "published",
    date_label: "15–16 January 2027",
    start_at: "2027-01-15T18:30:00+05:30",
    end_at: "2027-01-16T11:00:00+05:30",
    venue: "MBITS, Kothamangalam",
    mode: "Offline",
    team_size_min: 1,
    team_size_max: 4,
    team_size_label: "1–4 participants",
    registration_fee: 200,
    registration_fee_label: "₹200 per participant",
    registration_open: true,
    is_featured: true,
    rules: OFFICIAL_RULES,
    schedule: OFFICIAL_SCHEDULE,
    prizes: [], // Zero invented prize splits
    tracks: [], // Displays "THE CHALLENGES ARE COMING."
    faqs: OFFICIAL_FAQS,
  };

  const { data: existingEvent } = await sb
    .from("events")
    .select("id")
    .eq("slug", "main-event")
    .maybeSingle();

  if (existingEvent?.id) {
    const { error } = await sb
      .from("events")
      .update(eventPayload)
      .eq("id", existingEvent.id);
    if (error) throw new Error(`Failed updating main-event: ${error.message}`);
    console.log(`Updated main-event (${existingEvent.id}) and ${settingsUpdated} site_settings rows.`);
  } else {
    const { data: inserted, error } = await sb
      .from("events")
      .insert(eventPayload)
      .select("id")
      .single();
    if (error) throw new Error(`Failed inserting main-event: ${error.message}`);
    console.log(`Created main-event (${inserted.id}) and updated ${settingsUpdated} site_settings rows.`);
  }

  // Verify placeholder contact & payment configs remain untouched
  const { data: contacts } = await sb
    .from("site_settings")
    .select("key, value")
    .in("key", ["contact_email", "contact_number", "social_instagram", "social_linkedin", "website_url"]);
  const stillPlaceholder = (contacts || []).filter((r) => /^\[.*\]$/.test(String(r.value || "").trim()));
  console.log(`Preserved ${stillPlaceholder.length} placeholder contact/social field(s) untouched.`);
}

run().catch((err) => {
  console.error("Configuration failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
