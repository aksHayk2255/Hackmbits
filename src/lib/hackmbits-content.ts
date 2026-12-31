/**
 * Official HACKMBITS 2027 verified defaults and helpers.
 * Strictly contains ONLY organizer-provided facts — never invents prize splits,
 * contact details, social URLs, UPI IDs, bank details, or IEDC awards/stats.
 */

export const HACKMBITS_DEFAULTS = {
  eventName: "HACKMBITS",
  editionLabel: "HACKMBITS 2027",
  tagline: "Where the night compiles.",
  secondaryTagline: "Build. Innovate. Disrupt.",
  organizer: "Innovation and Entrepreneurship Development Centre (IEDC), MBITS",
  organizerShort: "IEDC MBITS",
  institution: "Mar Baselios Institute of Technology and Science (MBITS), Kothamangalam",
  institutionShort: "MBITS, Kothamangalam",
  address: "MBITS, NELLI MATTOM P.O., KOTHAMANGALAM, ERNAKULAM",
  category: "Inter-college Hackathon",
  dateLabel: "15–16 January 2027",
  durationLabel: "13-hour overnight hackathon",
  prizePoolLabel: "₹15,000",
  teamSizeMin: 1,
  teamSizeMax: 4,
  feePerTeam: 800,
  registrationOpens: "5 January 2027",
  registrationCloses: "13 January 2027",
  reportingTime: "5:30 PM – 6:30 PM",
  eventStartIso: "2027-01-15T18:30:00+05:30",
  eventEndIso: "2027-01-16T11:00:00+05:30",
  iedcReferenceUrl: "https://mbits.ac.in/planning-and-monitoring/iedc/",
  aboutParagraphs: [
    "HackMBITS is a 13-hour overnight hackathon organised by the Innovation and Entrepreneurship Development Centre (IEDC), Mar Baselios Institute of Technology and Science (MBITS), Kothamangalam.",
    "For one night, the campus turns into a neon-lit arena of builders. Students come together to brainstorm, design, code and pitch solutions to real-world problems — all within 13 intense hours.",
    "Whether you are a developer, designer, or a problem-solver with an idea, HackMBITS is where your idea compiles into reality.",
    "No sleep mode. Only build mode.",
  ],
  eligibleCourses: ["B.Tech", "MCA", "BCA"] as const,
};

export function calculateFeePerTeam(
  _memberCount?: number,
  feePerTeam = HACKMBITS_DEFAULTS.feePerTeam
): number {
  return Math.max(0, Number.isFinite(feePerTeam) ? feePerTeam : HACKMBITS_DEFAULTS.feePerTeam);
}

export function resolveConfiguredFeePerTeam(
  settings: Record<string, string>
): number {
  const raw = settings.registration_fee || settings.fee_per_team || "";
  const cleaned = raw.replace(/,/g, "").trim();
  const m = cleaned.match(/(\d+(?:\.\d{1,2})?)/);
  if (!m) return HACKMBITS_DEFAULTS.feePerTeam;
  const n = Number(m[1]);
  return Number.isFinite(n) && n >= 0 && n <= 100_000
    ? n
    : HACKMBITS_DEFAULTS.feePerTeam;
}

export const WHY_PARTICIPATE_ITEMS = [
  {
    title: "Ship in 13 Hours",
    desc: "Go from idea to working demo overnight.",
  },
  {
    title: "₹15,000 Prize Pool",
    desc: "Compete for cash prizes with your best build.",
  },
  {
    title: "Solo or Team",
    desc: "Build alone or with up to 4 friends.",
  },
  {
    title: "Network & Pitch",
    desc: "Meet student builders and present to judges.",
  },
];

export const OFFICIAL_TIMELINE = [
  { date: "5 Jan 2027", label: "Registration Opens", detail: "" },
  { date: "13 Jan 2027", label: "Registration Closes", detail: "" },
  { date: "15 Jan · 5:30 PM", label: "Reporting & Check-in", detail: "" },
  { date: "15 Jan · 6:30 PM", label: "Hackathon Starts", detail: "" },
  { date: "16 Jan · 11:00 AM", label: "Concludes", detail: "" },
];

export const OFFICIAL_RULES = [
  "Participants must currently be enrolled B.Tech, MCA or BCA students.",
  "Teams must contain 1–4 participants (including the team leader).",
  "All code must be written during hackathon hours.",
  "Plagiarised or pre-built projects are prohibited.",
  "Judges' decisions will be final.",
];

export const OFFICIAL_FAQS = [
  {
    q: "Who can participate?",
    a: "Currently enrolled B.Tech, MCA, and BCA students can participate in HACKMBITS 2027 (Inter-college Hackathon).",
  },
  {
    q: "Can I participate individually?",
    a: "Yes. Solo participation is allowed — the minimum team size is 1 participant.",
  },
  {
    q: "What is the maximum team size?",
    a: "A team can contain between 1 and 4 participants, including the team leader.",
  },
  {
    q: "What is the registration fee?",
    a: "The registration fee is a flat ₹800 per team (1 to 4 members), regardless of team size.",
  },
  {
    q: "What should participants bring?",
    a: "Participants should bring their laptops, chargers, college ID cards, and any necessary accessories for the hackathon.",
  },
  {
    q: "Where is the event conducted?",
    a: "MBITS, NELLI MATTOM P.O., KOTHAMANGALAM, ERNAKULAM.",
  },
  {
    q: "When does registration close?",
    a: "Registration opens on 5 January 2027 and closes on 13 January 2027.",
  },
];

export const IEDC_POINTS = [
  {
    title: "Innovation",
    desc: "Turning ideas into working prototypes.",
  },
  {
    title: "Entrepreneurship",
    desc: "Student-led startups and problem solving.",
  },
  {
    title: "Events & Sprints",
    desc: "Workshops and inter-college hackathons.",
  },
  {
    title: "Mentorship",
    desc: "Guidance for building and pitching.",
  },
];
