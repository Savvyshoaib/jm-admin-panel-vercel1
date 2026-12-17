/**
 * In-memory mock store for the WhatsApp agents workspace (`VITE_USE_MOCK_DATA=true`).
 *
 * `whatsappApi.ts` calls these functions instead of `/admin/qiko/*` and returns
 * the results unchanged: the store already holds the mapped UI shapes
 * (`WhatsAppLead`, `WhatsAppThreadMessage`, `WhatsAppWebinar`, `KnowledgeDocument`),
 * so the live and mock paths hand pages the same types.
 *
 * State lives in module memory only: a page reload re-seeds. Timestamps are
 * relative to when the store is (re)seeded so the inbox always looks current.
 *
 * `ownerName` values match the mock users in `mock-data.json` ("Ops Admin" is
 * the `admin@josephmews.com` account, "Alex Agent" the agent), so the inbox
 * "Mine" tab has content when signed in as the admin.
 */
import { ApiError } from "@/lib/apiClient";
import type {
  AudiencePreview,
  KnowledgeDocument,
  WhatsAppLead,
  WhatsAppThreadMessage,
  WhatsAppWebinar,
} from "@/data/whatsappWorkerMock";

export const MOCK_ADMIN_OWNER = "Ops Admin";
export const MOCK_AGENT_OWNER = "Alex Agent";

const CALENDLY_URL = "https://calendly.com/joseph-mews/investor-consult";

export type MockWhatsAppChannel = {
  connected: boolean;
  provider: string;
  detail: string;
  raw: Record<string, unknown>;
};

export type MockWhatsAppOverview = {
  totalLeads: number;
  newLeads: number;
  contacted: number;
  activeConversations: number;
  highIntent: number;
  handoffs: number;
  bookings: number;
  upcomingWebinars: number;
  responseRate: number;
  attentionCount: number;
  raw: Record<string, unknown>;
};

export type MockWhatsAppTemplate = {
  id: string;
  name: string;
  preview: string;
  language: string;
  approved: boolean;
  active: boolean;
};

export type MockLeadImportResult = {
  dryRun: boolean;
  created: number;
  updated: number;
  skipped: number;
  errors: string[];
  rows: Record<string, unknown>[];
  message: string;
  raw: Record<string, unknown>;
};

type Store = {
  leads: WhatsAppLead[];
  messages: Record<string, WhatsAppThreadMessage[]>;
  webinars: WhatsAppWebinar[];
  documents: KnowledgeDocument[];
  templates: MockWhatsAppTemplate[];
  channel: MockWhatsAppChannel;
  bookingRefs: Set<string>;
  seq: number;
};

let latencyMs = 60;
/** Tests set this to 0. */
export function setMockWhatsAppLatency(ms: number): void {
  latencyMs = Math.max(0, ms);
}

function settle<T>(value: T): Promise<T> {
  if (latencyMs <= 0) return Promise.resolve(value);
  return new Promise((resolve) => setTimeout(() => resolve(value), latencyMs));
}

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

function iso(offsetMs: number, base = Date.now()): string {
  return new Date(base + offsetMs).toISOString();
}

function lead(
  partial: Partial<WhatsAppLead> & Pick<WhatsAppLead, "id" | "name" | "phone">,
): WhatsAppLead {
  return {
    email: "",
    market: "UK",
    budget: null,
    interest: "Unknown",
    readiness: "Unknown",
    status: "Not Contacted",
    source: "",
    assignedRep: partial.ownerName ?? "Unassigned",
    conversationSummary: "",
    profileNotes: "",
    stage: "Lead",
    qualificationPct: 0,
    outreachNote: "",
    lastContactedAt: null,
    lastResponseAt: null,
    handoffRequested: false,
    whatsappConsent: true,
    optedOut: false,
    funding: "",
    timeline: "",
    preferredLocations: [],
    completeness: "unknown",
    inbound: false,
    hasConflict: false,
    conflictReason: null,
    ownerStatus: partial.ownerName ? "assigned" : "missing",
    ownerName: null,
    bookingState: "none",
    bookingEvidence: null,
    handoffState: "none",
    canResumeAutomation: false,
    suggestedReply: null,
    ...partial,
  };
}

function msg(
  leadId: string,
  n: number,
  role: WhatsAppThreadMessage["role"],
  body: string,
  at: string,
  status?: WhatsAppThreadMessage["status"],
): WhatsAppThreadMessage {
  return { id: `mock-msg-${leadId}-${n}`, leadId, role, body, at, ...(status ? { status } : {}) };
}

function seed(): Store {
  const now = Date.now();
  const t = (offsetMs: number) => iso(offsetMs, now);

  const leads: WhatsAppLead[] = [
    // 1. Joe-owned active chat (automation on, qualification underway).
    lead({
      id: "lead-sarah-jones",
      name: "Sarah Jones",
      email: "sarah.jones@example.com",
      phone: "+447700900123",
      market: "UK",
      budget: 250_000,
      interest: "High",
      readiness: "Near Term",
      status: "Active Conversation",
      source: "How to Invest in UK Property webinar",
      ownerName: MOCK_AGENT_OWNER,
      assignedRep: MOCK_AGENT_OWNER,
      conversationSummary:
        "Qualifying on Birmingham stock and mortgage eligibility ahead of the UK webinar.",
      profileNotes:
        "Mortgage-funded, around £250k, expects to invest within four months. Replied positively to the webinar invite.",
      stage: "Qualification - budget & location",
      qualificationPct: 65,
      outreachNote: "Joe is qualifying budget and location",
      lastContactedAt: t(-12 * MIN),
      lastResponseAt: t(-9 * MIN),
      funding: "Mortgage",
      timeline: "Within 4 months",
      preferredLocations: ["Birmingham", "Midlands"],
      completeness: "complete",
      suggestedReply:
        "Great, Sarah. A 25% deposit on £250k is about £62.5k. Shall I line up a short call with one of the team to walk through mortgage routes?",
    }),
    // 2. High intent, Calendly link already sent, awaiting a booking.
    lead({
      id: "lead-priya-patel",
      name: "Priya Patel",
      email: "priya.patel@example.com",
      phone: "+447700900456",
      market: "UK",
      budget: 400_000,
      interest: "High",
      readiness: "Ready Now",
      status: "Link Sent",
      source: "Birmingham investor guide",
      ownerName: MOCK_ADMIN_OWNER,
      assignedRep: MOCK_ADMIN_OWNER,
      conversationSummary:
        "Ready to buy a Birmingham two-bed. Calendly link sent for a consultation, no booking yet.",
      profileNotes: "Cash buyer, £400k, wants a completed unit with tenants in place.",
      stage: "Booking - link sent",
      qualificationPct: 90,
      outreachNote: "Calendly link sent",
      lastContactedAt: t(-3 * HOUR),
      lastResponseAt: t(-2.5 * HOUR),
      funding: "Cash",
      timeline: "Within 2 months",
      preferredLocations: ["Birmingham"],
      completeness: "complete",
      bookingState: "link_sent",
      bookingEvidence: `Calendly link sent ${new Date(now - 3 * HOUR).toUTCString()}`,
    }),
    // 3. Human handoff, automation may be resumed.
    lead({
      id: "lead-elena-rossi",
      name: "Elena Rossi",
      email: "elena.rossi@example.com",
      phone: "+447700900789",
      market: "UK + UAE",
      budget: 600_000,
      interest: "High",
      readiness: "Near Term",
      status: "Human Handoff",
      source: "Portfolio strategy webinar",
      ownerName: MOCK_ADMIN_OWNER,
      assignedRep: MOCK_ADMIN_OWNER,
      conversationSummary:
        "Asked about structuring a split UK/UAE portfolio and tax treatment. Needs a human.",
      profileNotes: "Existing UK landlord. Wants advice on diversifying into Dubai.",
      stage: "Handoff - pending",
      qualificationPct: 75,
      outreachNote: "Handoff requested, Joe paused",
      lastContactedAt: t(-50 * MIN),
      lastResponseAt: t(-30 * MIN),
      handoffRequested: true,
      handoffState: "pending",
      canResumeAutomation: true,
      funding: "Mixed",
      timeline: "Within 6 months",
      preferredLocations: ["Manchester", "Dubai Marina"],
      completeness: "partial",
    }),
    // 4. Human handoff where resuming automation is NOT authorised.
    lead({
      id: "lead-marcus-webb",
      name: "Marcus Webb",
      email: "marcus.webb@example.com",
      phone: "+447700900321",
      market: "UK",
      budget: 180_000,
      interest: "Medium",
      readiness: "Exploring",
      status: "Human Handoff",
      source: "Referral",
      ownerName: MOCK_AGENT_OWNER,
      assignedRep: MOCK_AGENT_OWNER,
      conversationSummary:
        "Raised a complaint about a previous enquiry. Must stay with a person until reviewed.",
      profileNotes: "Sensitive: prior complaint logged. Do not re-enable Joe without sign-off.",
      stage: "Handoff - compliance review",
      qualificationPct: 30,
      outreachNote: "Held for compliance review",
      lastContactedAt: t(-1 * DAY),
      lastResponseAt: t(-20 * HOUR),
      handoffRequested: true,
      handoffState: "pending",
      canResumeAutomation: false,
      completeness: "partial",
    }),
    // 5. Verified booked.
    lead({
      id: "lead-fatima-khan",
      name: "Fatima Khan",
      email: "fatima.khan@example.com",
      phone: "+447700900654",
      market: "UK",
      budget: 320_000,
      interest: "High",
      readiness: "Ready Now",
      status: "Verified Booked",
      source: "Leeds off-plan campaign",
      ownerName: MOCK_ADMIN_OWNER,
      assignedRep: MOCK_ADMIN_OWNER,
      conversationSummary: "Booked a consultation for Thursday. Reference verified.",
      profileNotes: "Buying for rental income. Mortgage pre-approved.",
      stage: "Booked",
      qualificationPct: 100,
      outreachNote: "Booking verified",
      lastContactedAt: t(-1 * DAY),
      lastResponseAt: t(-23 * HOUR),
      funding: "Mortgage",
      timeline: "Within 3 months",
      preferredLocations: ["Leeds"],
      completeness: "complete",
      bookingState: "verified",
      bookingEvidence: "Calendly ref CAL-48213, booked " + new Date(now - 1 * DAY).toUTCString(),
      handoffState: "success",
    }),
    // 6. Not contacted yet, no owner.
    lead({
      id: "lead-james-okafor",
      name: "James Okafor",
      email: "james.okafor@example.com",
      phone: "+447700900987",
      market: "UK",
      budget: 150_000,
      interest: "Unknown",
      readiness: "Unknown",
      status: "Not Contacted",
      source: "CSV import — November sheet",
      inbound: false,
      conversationSummary: "Imported from the November sheet. Joe has not messaged yet.",
    }),
    // 7. Opted out. Joe must stay silent.
    lead({
      id: "lead-tom-hughes",
      name: "Tom Hughes",
      email: "tom.hughes@example.com",
      phone: "+447700900222",
      market: "UK",
      budget: null,
      interest: "Low",
      readiness: "Unknown",
      status: "Opted Out",
      source: "Birmingham investor guide",
      ownerName: MOCK_AGENT_OWNER,
      assignedRep: MOCK_AGENT_OWNER,
      conversationSummary: "Replied STOP. WhatsApp is disabled for this contact.",
      stage: "Closed",
      outreachNote: "Opted out",
      lastContactedAt: t(-4 * DAY),
      lastResponseAt: t(-4 * DAY + 5 * MIN),
      whatsappConsent: false,
      optedOut: true,
      completeness: "partial",
    }),
    // 8. UAE lead, contacted and nurturing.
    lead({
      id: "lead-ahmed-al-mansoori",
      name: "Ahmed Al Mansoori",
      email: "ahmed.almansoori@example.com",
      phone: "+971501234567",
      market: "UAE",
      budget: 900_000,
      interest: "Medium",
      readiness: "Exploring",
      status: "Contacted",
      source: "Dubai off-plan briefing",
      ownerName: MOCK_AGENT_OWNER,
      assignedRep: MOCK_AGENT_OWNER,
      conversationSummary:
        "Resident in Abu Dhabi. Curious about UK yield versus Dubai off-plan. Joe sent the briefing invite.",
      profileNotes: "Prefers Arabic/English. Budget AED 3.3m equivalent.",
      stage: "Contacted - awaiting reply",
      qualificationPct: 20,
      outreachNote: "Webinar invite sent",
      lastContactedAt: t(-6 * HOUR),
      lastResponseAt: t(-5 * HOUR),
      funding: "Cash",
      timeline: "Within 12 months",
      preferredLocations: ["Dubai Marina", "Abu Dhabi"],
      completeness: "partial",
    }),
  ];

  const messages: Record<string, WhatsAppThreadMessage[]> = {
    "lead-sarah-jones": [
      msg("lead-sarah-jones", 1, "joe", "Hi Sarah, it's Joe from Joseph Mews. You registered for How to Invest in UK Property. Happy to look at Birmingham stock with you if that's still of interest.", t(-90 * MIN), "read"),
      msg("lead-sarah-jones", 2, "lead", "Hi Joe, yes. Birmingham and the Midlands. Budget is around £250k and I'd need a mortgage.", t(-80 * MIN)),
      msg("lead-sarah-jones", 3, "joe", "That's a strong fit. Are you looking to complete in the next few months?", t(-75 * MIN), "read"),
      msg("lead-sarah-jones", 4, "lead", "Within about four months if the numbers work. I want to check mortgage eligibility before I look at units.", t(-60 * MIN)),
      msg("lead-sarah-jones", 5, "system", "Qualification updated: budget £250k, mortgage, 4 months.", t(-59 * MIN)),
      msg("lead-sarah-jones", 6, "joe", "Understood. I'll send the webinar details, and one of the team can walk you through eligibility.", t(-12 * MIN), "delivered"),
      msg("lead-sarah-jones", 7, "lead", "Perfect, what deposit would I need on £250k?", t(-9 * MIN)),
    ],
    "lead-priya-patel": [
      msg("lead-priya-patel", 1, "joe", "Hi Priya, Joe here from Joseph Mews. You downloaded our Birmingham investor guide. Are you looking to buy soon?", t(-5 * HOUR), "read"),
      msg("lead-priya-patel", 2, "lead", "Yes, I'm a cash buyer and want something tenanted in Birmingham. Budget up to £400k.", t(-4.5 * HOUR)),
      msg("lead-priya-patel", 3, "joe", "We have two completed two-beds in the Jewellery Quarter with tenants in place. A consultation is the quickest way to see them.", t(-4 * HOUR), "read"),
      msg("lead-priya-patel", 4, "joe", `Here's the link to pick a time: ${CALENDLY_URL}`, t(-3 * HOUR), "read"),
      msg("lead-priya-patel", 5, "system", "Calendly link sent. Awaiting booking.", t(-3 * HOUR + MIN)),
      msg("lead-priya-patel", 6, "lead", "Thanks, I'll book this evening.", t(-2.5 * HOUR)),
    ],
    "lead-elena-rossi": [
      msg("lead-elena-rossi", 1, "joe", "Hi Elena, thanks for registering for the portfolio strategy webinar. What are you hoping to get from it?", t(-3 * HOUR), "read"),
      msg("lead-elena-rossi", 2, "lead", "I own two UK rentals and want to add Dubai. How would the tax work across both?", t(-2.5 * HOUR)),
      msg("lead-elena-rossi", 3, "joe", "That depends on residency and structure, so I'd rather get a person to answer properly.", t(-2 * HOUR), "read"),
      msg("lead-elena-rossi", 4, "lead", "Fine, can someone call me this week?", t(-30 * MIN)),
      msg("lead-elena-rossi", 5, "system", "Handoff requested: tax question needs a human. Joe paused.", t(-29 * MIN)),
    ],
    "lead-marcus-webb": [
      msg("lead-marcus-webb", 1, "lead", "I raised a complaint last month and nobody got back to me.", t(-1 * DAY - 2 * HOUR)),
      msg("lead-marcus-webb", 2, "joe", "I'm sorry to hear that, Marcus. I'm passing this to a colleague now.", t(-1 * DAY - 2 * HOUR + 3 * MIN), "read"),
      msg("lead-marcus-webb", 3, "system", "Handoff requested: complaint. Resume requires compliance sign-off.", t(-1 * DAY - 2 * HOUR + 4 * MIN)),
      msg("lead-marcus-webb", 4, "joe", "Hi Marcus, Alex here. I've found your complaint and I'm looking into it today.", t(-22 * HOUR), "read"),
      msg("lead-marcus-webb", 5, "lead", "Thank you, I'd appreciate a call back.", t(-20 * HOUR)),
    ],
    "lead-fatima-khan": [
      msg("lead-fatima-khan", 1, "joe", "Hi Fatima, Joe from Joseph Mews. Our Leeds off-plan release opens this month. Want the brochure?", t(-3 * DAY), "read"),
      msg("lead-fatima-khan", 2, "lead", "Yes please. I'm mortgage pre-approved up to £320k.", t(-3 * DAY + 20 * MIN)),
      msg("lead-fatima-khan", 3, "joe", `Brochure attached. You can book a consultation here: ${CALENDLY_URL}`, t(-2 * DAY), "read"),
      msg("lead-fatima-khan", 4, "system", "Booking verified: Calendly ref CAL-48213.", t(-1 * DAY)),
      msg("lead-fatima-khan", 5, "lead", "Booked for Thursday, thanks!", t(-23 * HOUR)),
    ],
    "lead-james-okafor": [],
    "lead-tom-hughes": [
      msg("lead-tom-hughes", 1, "joe", "Hi Tom, Joe from Joseph Mews. Our Birmingham investor guide is ready. Want me to send it?", t(-4 * DAY - 10 * MIN), "read"),
      msg("lead-tom-hughes", 2, "lead", "STOP", t(-4 * DAY + 5 * MIN)),
      msg("lead-tom-hughes", 3, "system", "Contact opted out. WhatsApp disabled.", t(-4 * DAY + 6 * MIN)),
    ],
    "lead-ahmed-al-mansoori": [
      msg("lead-ahmed-al-mansoori", 1, "joe", "Hi Ahmed, Joe from Joseph Mews. We're hosting a Dubai off-plan briefing next week. Shall I send the details?", t(-6 * HOUR), "read"),
      msg("lead-ahmed-al-mansoori", 2, "lead", "Yes. Do you also have UK options with comparable yield?", t(-5 * HOUR)),
    ],
  };

  const webinars: WhatsAppWebinar[] = [
    {
      id: "webinar-uk-invest",
      title: "How to Invest in UK Property",
      market: "UK",
      scheduledAt: t(7 * DAY),
      timezone: "Europe/London",
      status: "Scheduled",
      outreachMode: "Manual",
      relevantLeadIds: [
        "lead-sarah-jones",
        "lead-priya-patel",
        "lead-elena-rossi",
        "lead-fatima-khan",
        "lead-james-okafor",
        "lead-tom-hughes",
      ],
      engagement: { invited: 4, opened: 3, replied: 3, registered: 2, attended: 0 },
      audience: {
        total: 6,
        matching: 6,
        whatsappEligible: 5,
        excludedNoConsent: 0,
        optedOut: 1,
        finalAudience: 5,
      },
      suggestedCriteria: ["UK", "Birmingham", "Leeds", "Mortgage", "Ready Now"],
      description:
        "A 45-minute walkthrough of UK buy-to-let: yields, financing and how Joseph Mews sources stock.",
      url: "https://josephmews.example/webinars/uk-invest",
      templateName: "webinar_invite",
      templatePreview:
        "Hi {{1}}, we're hosting How to Invest in UK Property. Reserve your place: {{2}}",
      relevanceApproved: true,
      leadMatchReasons: {
        "lead-sarah-jones": ["Wants Birmingham stock", "Mortgage-funded, within 4 months"],
        "lead-priya-patel": ["Cash buyer", "Birmingham focus"],
        "lead-elena-rossi": ["Existing UK landlord"],
        "lead-fatima-khan": ["Leeds interest", "Booked a consultation"],
        "lead-james-okafor": ["UK market, imported lead"],
        "lead-tom-hughes": ["Matches UK criteria but opted out"],
      },
    },
    {
      id: "webinar-dubai-offplan",
      title: "Dubai Off-Plan Briefing",
      market: "UAE",
      scheduledAt: t(10 * DAY),
      timezone: "Asia/Dubai",
      status: "Draft",
      outreachMode: "Manual",
      relevantLeadIds: ["lead-ahmed-al-mansoori", "lead-elena-rossi"],
      engagement: { invited: 1, opened: 1, replied: 1, registered: 0, attended: 0 },
      audience: {
        total: 2,
        matching: 2,
        whatsappEligible: 2,
        excludedNoConsent: 0,
        optedOut: 0,
        finalAudience: 2,
      },
      suggestedCriteria: ["UAE", "Dubai Marina", "Off-plan", "UK + UAE"],
      description: "Payment plans, handover timelines and rental yields across Dubai off-plan launches.",
      url: "https://josephmews.example/webinars/dubai-offplan",
      templateName: "webinar_invite",
      templatePreview:
        "Hi {{1}}, we're hosting the Dubai Off-Plan Briefing. Reserve your place: {{2}}",
      relevanceApproved: true,
      leadMatchReasons: {
        "lead-ahmed-al-mansoori": ["UAE resident", "Asked about yields"],
        "lead-elena-rossi": ["Wants to add Dubai to a UK portfolio"],
      },
    },
  ];

  const documents: KnowledgeDocument[] = [
    {
      id: "uk-investor-faq",
      title: "UK investor FAQ",
      source: "upload",
      status: "approved",
      uploadedAt: t(-14 * DAY),
      uploadedBy: MOCK_ADMIN_OWNER,
      sizeLabel: "240 KB",
      failureReason: null,
      progress: null,
    },
    {
      id: "birmingham-stock-brief",
      title: "Birmingham stock brief.pdf",
      source: "upload",
      status: "processing",
      uploadedAt: t(-2 * HOUR),
      uploadedBy: MOCK_AGENT_OWNER,
      sizeLabel: "1.2 MB",
      failureReason: null,
      progress: 62,
    },
    {
      id: "dubai-yields-draft",
      title: "Dubai yields draft.docx",
      source: "upload",
      status: "failed",
      uploadedAt: t(-3 * DAY),
      uploadedBy: MOCK_AGENT_OWNER,
      sizeLabel: "880 KB",
      failureReason: "Unsupported format. Convert to PDF or Markdown.",
      progress: null,
    },
    {
      id: "jm-development-riverside-quarter",
      title: "Riverside Quarter (development)",
      source: "cms",
      status: "approved",
      uploadedAt: t(-1 * DAY),
      uploadedBy: "CMS sync",
      sizeLabel: "36 KB",
      failureReason: null,
      progress: null,
    },
  ];

  const templates: MockWhatsAppTemplate[] = [
    {
      id: "webinar_invite",
      name: "webinar_invite",
      preview: "Hi {{1}}, we're hosting {{2}}. Reserve your place: {{3}}",
      language: "en",
      approved: true,
      active: true,
    },
    {
      id: "intro_followup",
      name: "intro_followup",
      preview: "Hi {{1}}, it's Joe from Joseph Mews. Is now a good time to chat about property?",
      language: "en",
      approved: true,
      active: true,
    },
    {
      id: "consult_reminder",
      name: "consult_reminder",
      preview: "Hi {{1}}, a reminder of your consultation on {{2}}. Reply to reschedule.",
      language: "en",
      approved: true,
      active: false,
    },
  ];

  const bookingRefs = new Set<string>(["CAL-48213"]);

  return {
    leads,
    messages,
    webinars,
    documents,
    templates,
    channel: {
      connected: true,
      provider: "Interakt",
      detail:
        "Mock channel connected · configured · inbound on · auto-reply on",
      raw: {
        configured: true,
        inboundEnabled: true,
        autoReplyEnabled: true,
        lastInboundAt: t(-9 * MIN),
        lastSentAt: t(-12 * MIN),
        mock: true,
      },
    },
    bookingRefs,
    seq: 100,
  };
}


// ------------------------------------------------------------------ scale

/** Small deterministic PRNG so a given lead count always yields the same data. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST_NAMES = [
  "Amelia", "Noah", "Layla", "Oliver", "Zara", "Harry", "Imogen", "Yusuf", "Chloe", "Rahul",
  "Sophie", "Omar", "Grace", "Kwame", "Isla", "Daniel", "Mei", "Leo", "Nadia", "Callum",
  "Hannah", "Tariq", "Freya", "Ibrahim", "Ruby", "Dmitri", "Aisha", "Ewan", "Priyanka", "Jack",
];
const LAST_NAMES = [
  "Smith", "Ahmed", "Taylor", "Khan", "Brown", "Patel", "Wilson", "Hussain", "Evans", "Singh",
  "Thomas", "Ali", "Roberts", "Chowdhury", "Walker", "Mahmood", "Wright", "Begum", "Green", "Nasser",
  "Hall", "Rahman", "Wood", "Iqbal", "Clarke", "Haddad", "Jackson", "Malik", "Cooper", "Farah",
];
const SOURCES = [
  "Birmingham investor guide",
  "How to Invest in UK Property webinar",
  "Dubai off-plan briefing",
  "Leeds off-plan campaign",
  "Referral",
  "CSV import — scale test",
  "Website enquiry",
];
const LOCATIONS_UK = ["Birmingham", "Leeds", "Manchester", "Liverpool", "Sheffield", "London"];
const LOCATIONS_UAE = ["Dubai Marina", "Downtown Dubai", "Abu Dhabi", "Business Bay"];

type Shape = Pick<
  WhatsAppLead,
  | "status"
  | "stage"
  | "interest"
  | "readiness"
  | "bookingState"
  | "handoffState"
  | "handoffRequested"
  | "canResumeAutomation"
  | "optedOut"
  | "whatsappConsent"
>;

const SHAPES: { weight: number; shape: Partial<Shape> & Pick<Shape, "status" | "stage"> }[] = [
  { weight: 22, shape: { status: "Not Contacted", stage: "Lead" } },
  { weight: 16, shape: { status: "Contacted", stage: "Contacted - awaiting reply" } },
  { weight: 18, shape: { status: "Active Conversation", stage: "Qualification", interest: "High" } },
  { weight: 8, shape: { status: "No Response", stage: "No response", interest: "Low" } },
  { weight: 7, shape: { status: "Nurture", stage: "Nurture", interest: "Medium" } },
  { weight: 7, shape: { status: "High Intent", stage: "High intent", interest: "High", readiness: "Ready Now" } },
  { weight: 5, shape: { status: "Link Sent", stage: "Booking - link sent", interest: "High", bookingState: "link_sent" } },
  { weight: 4, shape: { status: "Awaiting Booking", stage: "Booking - awaiting", bookingState: "awaiting" } },
  { weight: 4, shape: { status: "Verified Booked", stage: "Booked", interest: "High", bookingState: "verified", handoffState: "success" } },
  { weight: 5, shape: { status: "Human Handoff", stage: "Handoff - pending", handoffRequested: true, handoffState: "pending", canResumeAutomation: true } },
  { weight: 1, shape: { status: "Human Handoff", stage: "Handoff - review", handoffRequested: true, handoffState: "pending", canResumeAutomation: false } },
  { weight: 3, shape: { status: "Opted Out", stage: "Closed", optedOut: true, whatsappConsent: false } },
];

function pickWeighted<T extends { weight: number }>(rows: T[], r: number): T {
  const total = rows.reduce((n, row) => n + row.weight, 0);
  let at = r * total;
  for (const row of rows) {
    at -= row.weight;
    if (at < 0) return row;
  }
  return rows[rows.length - 1]!;
}

const LEAD_LINES = [
  "Thanks, can you send more detail on the Birmingham units?",
  "What would the monthly mortgage payment look like?",
  "Is the service charge included in that yield?",
  "I'm travelling this week. Can we speak Thursday?",
  "Do you have anything with parking?",
  "What's the minimum deposit?",
  "Can I see floor plans?",
  "Are these freehold or leasehold?",
  "How long until completion?",
  "Sounds interesting, tell me more.",
];
const JOE_LINES = [
  "Happy to help. Here's a short summary of what's available.",
  "Good question. I'll check and come straight back to you.",
  "A consultation is the quickest way to see the numbers. Want a link?",
  "Understood. Is a call or a message better for you?",
  "Thanks for the reply. What budget range are you working with?",
  "Here are the next steps for reserving a unit.",
];

/**
 * Append `count` deterministic synthetic leads (with threads) to the store.
 * Used by `VITE_MOCK_WHATSAPP_LEAD_COUNT` and by tests to exercise paging.
 * Every 97th generated lead gets a 250-message thread.
 */
export function seedMockWhatsAppScale(count: number): void {
  const n = Math.max(0, Math.min(Math.floor(count), 20_000));
  if (n === 0) return;
  const rand = mulberry32(7919 + n);
  const now = Date.now();
  const owners = [MOCK_ADMIN_OWNER, MOCK_AGENT_OWNER, null, null];
  const ukWebinar = store.webinars.find((w) => w.market === "UK");
  const uaeWebinar = store.webinars.find((w) => w.market === "UAE");
  const startIndex = store.leads.length;

  for (let i = 0; i < n; i++) {
    const first = FIRST_NAMES[Math.floor(rand() * FIRST_NAMES.length)]!;
    const last = LAST_NAMES[Math.floor(rand() * LAST_NAMES.length)]!;
    const uae = rand() < 0.2;
    const both = !uae && rand() < 0.08;
    const market: WhatsAppLead["market"] = uae ? "UAE" : both ? "UK + UAE" : "UK";
    const idx = startIndex + i;
    const id = `lead-gen-${String(idx).padStart(5, "0")}`;
    const phone = uae
      ? `+97150${String(1_000_000 + idx).slice(-7)}`
      : `+44770${String(1_000_000 + idx).slice(-7)}`;
    const { shape } = pickWeighted(SHAPES, rand());
    const owner = shape.status === "Not Contacted" ? null : owners[Math.floor(rand() * owners.length)]!;
    const contacted = shape.status !== "Not Contacted";
    const lastContact = contacted ? now - Math.floor(rand() * 30 * DAY) : null;
    const replied = contacted && shape.status !== "No Response" && rand() < 0.75;
    const lastReply = replied && lastContact ? lastContact + Math.floor(rand() * 2 * HOUR) : null;
    const locs = (uae ? LOCATIONS_UAE : LOCATIONS_UK).filter(() => rand() < 0.4);
    const booking = shape.bookingState ?? "none";

    const created = lead({
      id,
      name: `${first} ${last}`,
      email: `${first}.${last}${idx}@example.com`.toLowerCase(),
      phone,
      market,
      budget: rand() < 0.85 ? Math.round((100 + rand() * 900) / 10) * 10_000 : null,
      interest: shape.interest ?? (["Medium", "Low", "Unknown"] as const)[Math.floor(rand() * 3)]!,
      readiness: shape.readiness ?? (["Near Term", "Exploring", "Unknown"] as const)[Math.floor(rand() * 3)]!,
      status: shape.status,
      stage: shape.stage,
      source: SOURCES[Math.floor(rand() * SOURCES.length)]!,
      ownerName: owner,
      assignedRep: owner ?? "Unassigned",
      ownerStatus: owner ? "assigned" : "missing",
      conversationSummary: contacted
        ? `${first} is ${shape.status.toLowerCase()}. ${locs.length ? `Interested in ${locs.join(", ")}.` : "Location not yet captured."}`
        : "Imported. Joe has not messaged yet.",
      lastContactedAt: lastContact ? new Date(lastContact).toISOString() : null,
      lastResponseAt: lastReply ? new Date(lastReply).toISOString() : null,
      handoffRequested: shape.handoffRequested ?? false,
      handoffState: shape.handoffState ?? "none",
      canResumeAutomation: shape.canResumeAutomation ?? false,
      optedOut: shape.optedOut ?? false,
      whatsappConsent: shape.whatsappConsent ?? rand() < 0.93,
      preferredLocations: locs,
      funding: rand() < 0.5 ? "Mortgage" : "Cash",
      timeline: ["Within 3 months", "Within 6 months", "Within 12 months"][Math.floor(rand() * 3)]!,
      completeness: (["complete", "partial", "unknown"] as const)[Math.floor(rand() * 3)]!,
      bookingState: booking,
      bookingEvidence: booking === "verified" ? `Calendly ref CAL-${70000 + idx}` : null,
      hasConflict: rand() < 0.02,
      conflictReason: null,
    });
    if (created.hasConflict) created.conflictReason = "Phone matches another lead";
    store.leads.push(created);

    // Thread: oldest first, ending at the lead's last activity.
    const longThread = i % 97 === 0 && contacted;
    const total = !contacted ? 0 : longThread ? 250 : 2 + Math.floor(rand() * 7);
    const end = Math.max(lastReply ?? 0, lastContact ?? 0) || now;
    const thread: WhatsAppThreadMessage[] = [];
    for (let m = 0; m < total; m++) {
      const at = new Date(end - (total - 1 - m) * (longThread ? 20 * MIN : 3 * MIN)).toISOString();
      const fromLead = m % 2 === 1 && (replied || m < total - 1);
      thread.push(
        msg(
          id,
          m + 1,
          fromLead ? "lead" : "joe",
          fromLead
            ? LEAD_LINES[Math.floor(rand() * LEAD_LINES.length)]!
            : JOE_LINES[Math.floor(rand() * JOE_LINES.length)]!,
          at,
          fromLead ? undefined : "read",
        ),
      );
    }
    store.messages[id] = thread;

    const eligible = created.whatsappConsent && !created.optedOut;
    for (const w of [ukWebinar, uaeWebinar]) {
      if (!w) continue;
      const wanted = w.market === "UAE" ? "uae" : "uk";
      if (market.toLowerCase().includes(wanted)) {
        w.relevantLeadIds.push(id);
        w.audience.total += 1;
        w.audience.matching += 1;
        if (created.whatsappConsent) w.audience.whatsappEligible += 1;
        if (!created.whatsappConsent && !created.optedOut) w.audience.excludedNoConsent += 1;
        if (created.optedOut) w.audience.optedOut += 1;
        if (eligible) w.audience.finalAudience += 1;
      }
    }
  }
}

function envLeadCount(): number {
  const raw = Number(import.meta.env.VITE_MOCK_WHATSAPP_LEAD_COUNT);
  return Number.isFinite(raw) && raw > 0 ? raw : 0;
}

let store: Store = seed();
seedMockWhatsAppScale(envLeadCount());

/** Re-seed the store. Used by tests and the "reset" escape hatch in dev tools. */
export function resetMockWhatsApp(options?: { extraLeads?: number }): void {
  store = seed();
  seedMockWhatsAppScale(options?.extraLeads ?? envLeadCount());
}

// ---------------------------------------------------------------- helpers

function cloneLead(l: WhatsAppLead): WhatsAppLead {
  return { ...l, preferredLocations: [...l.preferredLocations] };
}

function cloneWebinar(w: WhatsAppWebinar): WhatsAppWebinar {
  return {
    ...w,
    relevantLeadIds: [...w.relevantLeadIds],
    engagement: { ...w.engagement },
    audience: { ...w.audience },
    suggestedCriteria: [...w.suggestedCriteria],
    ...(w.leadMatchReasons
      ? {
          leadMatchReasons: Object.fromEntries(
            Object.entries(w.leadMatchReasons).map(([k, v]) => [k, [...v]]),
          ),
        }
      : {}),
  };
}

function findLead(leadId: string): WhatsAppLead {
  const found = store.leads.find((l) => l.id === leadId);
  if (!found) throw new ApiError("Lead not found.", 404);
  return found;
}

function nextId(prefix: string): string {
  store.seq += 1;
  return `${prefix}-${store.seq}`;
}

function appendMessage(
  leadId: string,
  role: WhatsAppThreadMessage["role"],
  body: string,
  status?: WhatsAppThreadMessage["status"],
): WhatsAppThreadMessage {
  const message: WhatsAppThreadMessage = {
    id: nextId(`mock-msg-${leadId}`),
    leadId,
    role,
    body,
    at: new Date().toISOString(),
    ...(status ? { status } : {}),
  };
  (store.messages[leadId] ??= []).push(message);
  return message;
}

function isEligible(l: WhatsAppLead): boolean {
  return l.whatsappConsent && !l.optedOut;
}

function audienceFor(leads: WhatsAppLead[]): AudiencePreview {
  const optedOut = leads.filter((l) => l.optedOut).length;
  const excludedNoConsent = leads.filter((l) => !l.whatsappConsent && !l.optedOut).length;
  const whatsappEligible = leads.filter((l) => l.whatsappConsent).length;
  return {
    total: leads.length,
    matching: leads.length,
    whatsappEligible,
    excludedNoConsent,
    optedOut,
    finalAudience: leads.filter(isEligible).length,
  };
}

function marketMatches(leadMarket: string, wanted: string): boolean {
  const w = wanted.trim().toLowerCase();
  if (!w) return true;
  const m = leadMarket.toLowerCase();
  if (m.includes(w)) return true;
  if (w.includes("uk") && w.includes("uae")) return m.includes("uk") || m.includes("uae");
  return w.split(/[+,/ ]+/).filter(Boolean).some((part) => m.includes(part));
}

// ------------------------------------------------------------------ status

export async function mockChannelStatus(): Promise<MockWhatsAppChannel> {
  return settle({ ...store.channel, raw: { ...store.channel.raw } });
}

export async function mockConnectionHealth(): Promise<{
  online: boolean;
  pingOk: boolean;
  healthOk: boolean;
  pingMs: number | null;
  healthMs: number | null;
  pingDetail: string;
  healthDetail: string;
}> {
  return settle({
    online: true,
    pingOk: true,
    healthOk: true,
    pingMs: 12,
    healthMs: 8,
    pingDetail: "pong (mock)",
    healthDetail: "OK (mock)",
  });
}

export async function mockOverview(): Promise<MockWhatsAppOverview> {
  const leads = store.leads;
  const byStatus: Record<string, number> = {};
  for (const l of leads) byStatus[l.status] = (byStatus[l.status] ?? 0) + 1;
  const total = leads.length;
  const newLeads = leads.filter((l) => l.status === "Not Contacted" || l.status === "New").length;
  const contacted = total - newLeads;
  const active = leads.filter((l) => l.status === "Active Conversation").length;
  const handoffs = leads.filter((l) => l.status === "Human Handoff").length;
  const highIntent = leads.filter(
    (l) => l.status === "High Intent" || l.status === "Link Sent",
  ).length;
  const bookings = leads.filter((l) => l.bookingState === "verified").length;
  const responded = leads.filter((l) => l.lastResponseAt).length;
  const now = Date.now();
  const upcomingWebinars = store.webinars.filter(
    (w) =>
      (w.status === "Scheduled" || w.status === "Draft" || w.status === "Active") &&
      new Date(w.scheduledAt).getTime() > now,
  ).length;
  return settle({
    totalLeads: total,
    newLeads,
    contacted,
    activeConversations: active,
    highIntent,
    handoffs,
    bookings,
    upcomingWebinars,
    responseRate: contacted > 0 ? Math.round((responded / contacted) * 100) : 0,
    attentionCount: active + handoffs + highIntent,
    raw: {
      leads: { total, byStatus, inHandoff: handoffs, booked: bookings },
      byStatus,
      sends7d: { sent: 14, delivered: 13, read: 9, failed: 0 },
      mock: true,
    },
  });
}

// ------------------------------------------------------------------- leads

export async function mockListLeads(query?: {
  limit?: number;
  offset?: number;
  q?: string;
  status?: string;
}): Promise<{ items: WhatsAppLead[]; total: number; message: string }> {
  const q = query?.q?.trim().toLowerCase() ?? "";
  const status = query?.status?.trim().toLowerCase() ?? "";
  const filtered = store.leads.filter((l) => {
    if (status && l.status.toLowerCase() !== status) return false;
    if (!q) return true;
    return [l.name, l.email, l.phone, l.source].some((v) => v.toLowerCase().includes(q));
  });
  const offset = query?.offset ?? 0;
  const limit = query?.limit ?? 100;
  return settle({
    items: filtered.slice(offset, offset + limit).map(cloneLead),
    total: filtered.length,
    message: "Success.",
  });
}

export async function mockGetLead(
  leadId: string,
): Promise<{ lead: WhatsAppLead | null; message: string }> {
  const found = store.leads.find((l) => l.id === leadId);
  return settle({ lead: found ? cloneLead(found) : null, message: "Success." });
}

export async function mockCreateLead(
  input: Record<string, unknown>,
): Promise<{ lead: WhatsAppLead; message: string }> {
  const name = String(input.name ?? "").trim();
  const phone = String(input.phone ?? "").trim();
  if (!name) throw new ApiError("Name is required.", 422);
  if (!/^\+?[0-9 ()-]{7,}$/.test(phone)) throw new ApiError("Phone must be a valid number.", 422);
  if (store.leads.some((l) => l.phone.replace(/\s/g, "") === phone.replace(/\s/g, ""))) {
    throw new ApiError("A lead with this phone number already exists.", 409);
  }
  const owner = typeof input.assignedRep === "string" ? input.assignedRep.trim() : "";
  const market = String(input.market ?? "UK");
  const created = lead({
    id: nextId("lead-mock"),
    name,
    phone,
    email: String(input.email ?? ""),
    market: (["UK", "UAE", "UK + UAE", "Undecided"].includes(market)
      ? market
      : "UK") as WhatsAppLead["market"],
    budget: typeof input.budget === "number" ? input.budget : null,
    source: String(input.source ?? "Manual entry"),
    ownerName: owner || null,
    assignedRep: owner || "Unassigned",
    whatsappConsent: Boolean(input.consent),
    conversationSummary: "Added manually. Joe has not messaged yet.",
  });
  store.leads.unshift(created);
  store.messages[created.id] = [];
  return settle({ lead: cloneLead(created), message: "Lead created." });
}

export async function mockHandoffLead(
  leadId: string,
  reason: string,
): Promise<{ lead: WhatsAppLead | null; message: string }> {
  const target = findLead(leadId);
  if (target.optedOut) throw new ApiError("Lead has opted out.", 409);
  target.status = "Human Handoff";
  target.handoffRequested = true;
  target.handoffState = "pending";
  // The requester is a human at the console, so they may hand the chat back.
  target.canResumeAutomation = true;
  target.stage = "Handoff - pending";
  target.outreachNote = "Handoff requested, Joe paused";
  appendMessage(leadId, "system", `Handoff requested: ${reason.trim() || "no reason given"}. Joe paused.`);
  return settle({ lead: cloneLead(target), message: "Handoff requested. Joe paused." });
}

export async function mockResumeLead(
  leadId: string,
): Promise<{ lead: WhatsAppLead | null; message: string }> {
  const target = findLead(leadId);
  if (!target.canResumeAutomation) {
    throw new ApiError("Resuming automation for this lead needs sign-off.", 403);
  }
  target.status = "Active Conversation";
  target.handoffRequested = false;
  target.handoffState = "none";
  target.canResumeAutomation = false;
  target.stage = "Qualification";
  target.outreachNote = "Automation resumed";
  appendMessage(leadId, "system", "Automation resumed. Joe is replying again.");
  return settle({ lead: cloneLead(target), message: "Automation resumed." });
}

export async function mockBookLead(
  leadId: string,
  input: { bookedAt: string; reference: string; owner?: string },
): Promise<{ lead: WhatsAppLead | null; message: string; recorded: boolean }> {
  const target = findLead(leadId);
  const reference = input.reference.trim();
  if (store.bookingRefs.has(reference)) {
    return settle({
      lead: cloneLead(target),
      recorded: false,
      message: "Booking already recorded for this reference.",
    });
  }
  store.bookingRefs.add(reference);
  target.status = "Verified Booked";
  target.bookingState = "verified";
  target.bookingEvidence = `Booking ref ${reference}, booked ${new Date(input.bookedAt).toUTCString()}`;
  target.stage = "Booked";
  target.qualificationPct = 100;
  target.outreachNote = "Booking verified";
  if (input.owner?.trim()) {
    target.ownerName = input.owner.trim();
    target.assignedRep = input.owner.trim();
    target.ownerStatus = "assigned";
  }
  appendMessage(leadId, "system", `Booking verified: ref ${reference}.`);
  return settle({ lead: cloneLead(target), recorded: true, message: "Booking recorded." });
}

export async function mockImportLeads(
  file: File,
  options?: { dryRun?: boolean; consentSource?: string },
): Promise<MockLeadImportResult> {
  const dryRun = options?.dryRun ?? true;
  const text = typeof file.text === "function" ? await file.text() : "";
  const isCsv = /\.csv$/i.test(file.name) || file.type === "text/csv";
  if (!isCsv || !text.trim()) {
    return settle({
      dryRun,
      created: 0,
      updated: 0,
      skipped: 0,
      errors: ["Mock mode reads CSV files with name and phone columns only."],
      rows: [],
      message: dryRun ? "Import preview ready." : "Import applied.",
      raw: { mock: true },
    });
  }
  const [headerLine, ...lines] = text.split(/\r?\n/).filter((line) => line.trim());
  const headers = headerLine.split(",").map((h) => h.trim().toLowerCase());
  const col = (name: string) => headers.indexOf(name);
  const nameIdx = col("name");
  const phoneIdx = col("phone");
  const emailIdx = col("email");
  const errors: string[] = [];
  const rows: Record<string, unknown>[] = [];
  let created = 0;
  let skipped = 0;
  if (nameIdx < 0 || phoneIdx < 0) {
    errors.push("Missing required columns: name, phone.");
  } else {
    lines.forEach((line, i) => {
      const cells = line.split(",").map((c) => c.trim());
      const name = cells[nameIdx] ?? "";
      const phone = cells[phoneIdx] ?? "";
      if (!name || !/^\+?[0-9 ()-]{7,}$/.test(phone)) {
        errors.push(`Row ${i + 2}: invalid name or phone.`);
        return;
      }
      if (store.leads.some((l) => l.phone.replace(/\s/g, "") === phone.replace(/\s/g, ""))) {
        skipped += 1;
        rows.push({ row: i + 2, name, phone, outcome: "duplicate" });
        return;
      }
      created += 1;
      rows.push({ row: i + 2, name, phone, outcome: "new" });
      if (!dryRun) {
        const imported = lead({
          id: nextId("lead-mock"),
          name,
          phone,
          email: emailIdx >= 0 ? (cells[emailIdx] ?? "") : "",
          source: `CSV import — ${file.name}`,
          whatsappConsent: Boolean(options?.consentSource),
          conversationSummary: "Imported from a lead sheet. Joe has not messaged yet.",
        });
        store.leads.unshift(imported);
        store.messages[imported.id] = [];
      }
    });
  }
  return settle({
    dryRun,
    created,
    updated: 0,
    skipped,
    errors,
    rows,
    message: dryRun ? "Import preview ready." : "Import applied.",
    raw: { created, skipped, mock: true },
  });
}

// ---------------------------------------------------------------- messages

export async function mockListMessages(
  leadId: string,
  query?: { limit?: number; offset?: number },
): Promise<{ items: WhatsAppThreadMessage[]; total: number; message: string }> {
  findLead(leadId);
  const all = [...(store.messages[leadId] ?? [])].sort((a, b) => a.at.localeCompare(b.at));
  const offset = query?.offset ?? 0;
  const limit = query?.limit ?? 50;
  return settle({
    items: all.slice(offset, offset + limit).map((m) => ({ ...m })),
    total: all.length,
    message: "Success.",
  });
}

export async function mockSendMessage(
  leadId: string,
  input: { text: string; sentBy: string },
): Promise<{ message: string; item: WhatsAppThreadMessage }> {
  const target = findLead(leadId);
  const text = input.text.trim();
  if (!text) throw new ApiError("Message text is required.", 422);
  if (target.optedOut) throw new ApiError("This lead opted out of WhatsApp.", 409);
  if (!target.whatsappConsent) throw new ApiError("This lead has not given WhatsApp consent.", 409);
  const item = appendMessage(leadId, "joe", text, "sent");
  target.lastContactedAt = item.at;
  target.outreachNote = `Message sent by ${input.sentBy || "admin"}`;
  if (target.status === "Not Contacted" || target.status === "New") {
    target.status = "Contacted";
    target.stage = "Contacted - awaiting reply";
  }
  // A person writing takes the chat over from Joe until it is handed back.
  if (target.status === "Active Conversation") {
    target.status = "Human Handoff";
    target.handoffRequested = true;
    target.handoffState = "pending";
    target.canResumeAutomation = true;
    appendMessage(leadId, "system", `${input.sentBy || "An admin"} took over. Joe paused.`);
  }
  target.suggestedReply = null;
  return settle({ message: "Message sent.", item: { ...item } });
}

// ---------------------------------------------------------------- webinars

export async function mockListWebinars(query?: {
  limit?: number;
  offset?: number;
}): Promise<{ items: WhatsAppWebinar[]; total: number; message: string }> {
  const offset = query?.offset ?? 0;
  const limit = query?.limit ?? 100;
  return settle({
    items: store.webinars.slice(offset, offset + limit).map(cloneWebinar),
    total: store.webinars.length,
    message: "Success.",
  });
}

export async function mockGetWebinar(
  webinarId: string,
): Promise<{ webinar: WhatsAppWebinar | null; message: string }> {
  const found = store.webinars.find((w) => w.id === webinarId);
  return settle({ webinar: found ? cloneWebinar(found) : null, message: "Success." });
}

export async function mockCreateWebinar(
  input: Record<string, unknown>,
): Promise<{ webinar: WhatsAppWebinar; message: string }> {
  const title = String(input.title ?? input.name ?? "").trim();
  if (!title) throw new ApiError("Title is required.", 422);
  const market = String(input.market ?? "UK");
  const relevant = store.leads.filter((l) => marketMatches(l.market, market));
  const webinar: WhatsAppWebinar = {
    id: nextId("webinar-mock"),
    title,
    market,
    scheduledAt: String(input.scheduledAt ?? new Date(Date.now() + 14 * DAY).toISOString()),
    timezone: String(input.timezone ?? "Europe/London"),
    status: "Draft",
    outreachMode: "Manual",
    relevantLeadIds: relevant.map((l) => l.id),
    engagement: { invited: 0, opened: 0, replied: 0, registered: 0, attended: 0 },
    audience: audienceFor(relevant),
    suggestedCriteria: [market],
    description: String(input.description ?? ""),
    url: typeof input.url === "string" && input.url ? input.url : undefined,
    relevanceApproved: true,
  };
  store.webinars.unshift(webinar);
  return settle({ webinar: cloneWebinar(webinar), message: "Webinar created." });
}

export async function mockWebinarMatches(
  webinarId: string,
  query?: { eligible?: boolean; limit?: number; offset?: number },
): Promise<{ items: WhatsAppLead[]; total: number }> {
  const webinar = store.webinars.find((w) => w.id === webinarId);
  if (!webinar) throw new ApiError("Webinar not found.", 404);
  let matches = webinar.relevantLeadIds
    .map((id) => store.leads.find((l) => l.id === id))
    .filter((l): l is WhatsAppLead => Boolean(l));
  if (query?.eligible ?? true) matches = matches.filter(isEligible);
  const offset = query?.offset ?? 0;
  const limit = query?.limit ?? 50;
  return settle({
    items: matches.slice(offset, offset + limit).map(cloneLead),
    total: matches.length,
  });
}

export async function mockPreviewAudience(input: {
  criteria: Record<string, unknown>;
  market?: string;
}): Promise<{ audience: AudiencePreview; items: WhatsAppLead[]; message: string }> {
  const market = String(input.market ?? input.criteria.market ?? "");
  const matches = store.leads.filter((l) => marketMatches(l.market, market));
  return settle({
    audience: audienceFor(matches),
    items: matches.map(cloneLead),
    message: "Audience preview ready.",
  });
}

export async function mockWebinarMetrics(
  webinarId: string,
): Promise<Record<string, unknown>> {
  const webinar = store.webinars.find((w) => w.id === webinarId);
  if (!webinar) throw new ApiError("Webinar not found.", 404);
  return settle({ ...webinar.engagement });
}

export async function mockDeleteWebinarOutcome(
  webinarId: string,
  leadId: string,
): Promise<{ message: string }> {
  const webinar = store.webinars.find((w) => w.id === webinarId);
  if (!webinar) throw new ApiError("Webinar not found.", 404);
  webinar.engagement.registered = Math.max(0, webinar.engagement.registered - 1);
  void leadId;
  return settle({ message: "Outcome removed." });
}

export async function mockSendWebinarTemplate(
  webinarId: string,
  body: { templateName: string; leadIds?: string[] },
): Promise<{ message: string }> {
  const webinar = store.webinars.find((w) => w.id === webinarId);
  if (!webinar) throw new ApiError("Webinar not found.", 404);
  const template = store.templates.find(
    (t) => t.id === body.templateName || t.name === body.templateName,
  );
  const targetIds = body.leadIds?.length ? body.leadIds : webinar.relevantLeadIds;
  const recipients = targetIds
    .map((id) => store.leads.find((l) => l.id === id))
    .filter((l): l is WhatsAppLead => Boolean(l) && isEligible(l as WhatsAppLead));
  for (const recipient of recipients) {
    const text = (template?.preview ?? webinar.templatePreview ?? `Invite to ${webinar.title}`)
      .replace("{{1}}", recipient.name.split(" ")[0])
      .replace("{{2}}", webinar.title)
      .replace("{{3}}", webinar.url ?? "");
    const item = appendMessage(recipient.id, "joe", text, "sent");
    recipient.lastContactedAt = item.at;
    if (recipient.status === "Not Contacted" || recipient.status === "New") {
      recipient.status = "Contacted";
    }
  }
  webinar.engagement.invited += recipients.length;
  return settle({ message: `Template send queued for ${recipients.length} lead(s).` });
}

// --------------------------------------------------------------- templates

export async function mockListTemplates(query?: {
  active?: boolean;
}): Promise<{ items: Record<string, unknown>[] }> {
  const items = store.templates
    .filter((t) => !query?.active || t.active)
    .map((t) => ({ ...t }));
  return settle({ items });
}

export async function mockSetTemplateActive(
  templateId: string,
  active: boolean,
): Promise<{ message: string }> {
  const template = store.templates.find((t) => t.id === templateId);
  if (!template) throw new ApiError("Template not found.", 404);
  template.active = active;
  return settle({ message: active ? "Template activated." : "Template deactivated." });
}

// --------------------------------------------------------------- knowledge

export async function mockListDocuments(): Promise<{
  items: KnowledgeDocument[];
  message: string;
}> {
  return settle({ items: store.documents.map((d) => ({ ...d })), message: "Success." });
}

function upsertDocument(doc: KnowledgeDocument): KnowledgeDocument {
  const idx = store.documents.findIndex((d) => d.id === doc.id);
  if (idx >= 0) store.documents[idx] = doc;
  else store.documents.unshift(doc);
  return { ...doc };
}

export async function mockPutDocument(input: {
  docId: string;
  text: string;
}): Promise<{ document: KnowledgeDocument; message: string }> {
  const bytes = new TextEncoder().encode(input.text).length;
  const document = upsertDocument({
    id: input.docId,
    title: input.docId,
    source: "upload",
    status: "approved",
    uploadedAt: new Date().toISOString(),
    uploadedBy: MOCK_ADMIN_OWNER,
    sizeLabel: `${Math.max(1, Math.round(bytes / 1024))} KB`,
    failureReason: null,
    progress: null,
  });
  return settle({ document, message: "Document saved." });
}

export async function mockUploadDocument(input: {
  docId: string;
  file: File;
}): Promise<{ document: KnowledgeDocument; message: string }> {
  const bytes = input.file.size;
  const document = upsertDocument({
    id: input.docId,
    title: input.file.name || input.docId,
    source: "upload",
    status: "approved",
    uploadedAt: new Date().toISOString(),
    uploadedBy: MOCK_ADMIN_OWNER,
    sizeLabel:
      bytes >= 1024 * 1024
        ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.max(1, Math.round(bytes / 1024))} KB`,
    failureReason: null,
    progress: null,
  });
  return settle({ document, message: "Document uploaded." });
}

export async function mockDeleteDocument(docId: string): Promise<{ message: string }> {
  const before = store.documents.length;
  store.documents = store.documents.filter((d) => d.id !== docId);
  if (store.documents.length === before) throw new ApiError("Document not found.", 404);
  return settle({ message: "Document deleted." });
}

export async function mockSyncDevelopments(): Promise<{ message: string }> {
  const syncedAt = new Date().toISOString();
  for (const [id, title] of [
    ["jm-development-riverside-quarter", "Riverside Quarter (development)"],
    ["jm-development-canal-wharf", "Canal Wharf (development)"],
  ] as const) {
    upsertDocument({
      id,
      title,
      source: "cms",
      status: "approved",
      uploadedAt: syncedAt,
      uploadedBy: "CMS sync",
      sizeLabel: "36 KB",
      failureReason: null,
      progress: null,
    });
  }
  return settle({ message: "Developments synced (mock)." });
}
