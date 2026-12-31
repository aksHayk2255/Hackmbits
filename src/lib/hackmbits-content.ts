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
  prizePoolLabel: "₹20,000",
  teamSizeMin: 1,
  teamSizeMax: 4,
  feePerParticipant: 200,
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
  memberCount: number,
  feePerParticipant = HACKMBITS_DEFAULTS.feePerParticipant
): number {
  const safeCount = Math.max(1, Math.min(4, Math.floor(memberCount)));
  const safeRate = Math.max(0, Number.isFinite(feePerParticipant) ? feePerParticipant : 200);
  return safeCount * safeRate;
}

export function resolveConfiguredFeePerParticipant(
  settings: Record<string, string>
): number {
  const raw = settings.fee_per_participant || settings.registration_fee || "";
  const cleaned = raw.replace(/,/g, "").trim();
  const m = cleaned.match(/(\d+(?:\.\d{1,2})?)/);
  if (!m) return HACKMBITS_DEFAULTS.feePerParticipant;
  const n = Number(m[1]);
  return Number.isFinite(n) && n >= 0 && n <= 100_000
    ? n
    : HACKMBITS_DEFAULTS.feePerParticipant;
}

export const WHY_PARTICIPATE_ITEMS = [
  {
    title: "Build a working product in 13 hours",
    desc: "Go from blank screen to functioning prototype inside one focused overnight sprint.",
  },
  {
    title: "Compete for a ₹20,000 prize pool",
    desc: "Bring your sharpest idea and execution to compete for the official HackMBITS prize pool.",
  },
  {
    title: "Learn rapid prototyping",
    desc: "Ship fast, iterate under pressure, and sharpen practical product-building instincts.",
  },
  {
    title: "Improve teamwork",
    desc: "Collaborate solo or with up to 4 builders across design, code, and pitching.",
  },
  {
    title: "Develop problem-solving skills",
    desc: "Break down real-world challenges into clear, testable engineering solutions.",
  },
  {
    title: "Pitch ideas",
    desc: "Present what you built clearly and defend your technical and product decisions.",
  },
  {
    title: "Network with innovators",
    desc: "Meet fellow B.Tech, MCA, and BCA student builders across colleges.",
  },
  {
    title: "Convert ideas into working solutions",
    desc: "Turn concepts you've sketched in notebooks into live, demo-ready builds.",
  },
];

export const OFFICIAL_TIMELINE = [
  { date: "5 January 2027", label: "Registration Opens", detail: "Team leader accounts and registrations go live." },
  { date: "13 January 2027", label: "Registration Closes", detail: "Final cutoff for team registration and fee submission." },
  { date: "15 January 2027", label: "Event Day", detail: "MBITS, Kothamangalam campus arena opens for builders." },
  { date: "5:30 PM – 6:30 PM", label: "Reporting", detail: "Participant check-in and team verification at MBITS." },
  { date: "6:30 PM", label: "Hackathon Begins", detail: "13-hour overnight build sprint officially compiles." },
  { date: "16 January 2027", label: "Hackathon Ends", detail: "Overnight build concludes at the MBITS arena." },
  { date: "11:00 AM", label: "Scheduled Ending Time", detail: "Official scheduled conclusion on 16 January 2027." },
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
    a: "The registration fee is ₹200 per participant: ₹200 for 1 member, ₹400 for 2, ₹600 for 3, and ₹800 for 4. Fees are calculated automatically and verified server-side.",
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
    title: "Encouraging Innovation",
    desc: "Fosters a campus culture where students explore emerging technologies and turn curiosity into prototypes.",
  },
  {
    title: "Entrepreneurship Development",
    desc: "Supports student-led ideation and entrepreneurial thinking grounded in solving real-world problems.",
  },
  {
    title: "Student Innovation Activities",
    desc: "Organizes technical workshops, build sprints, and inter-college events such as HACKMBITS 2027.",
  },
  {
    title: "Mentorship & Technical Development",
    desc: "Connects students with guidance and collaborative spaces to strengthen engineering and pitching skills.",
  },
];
