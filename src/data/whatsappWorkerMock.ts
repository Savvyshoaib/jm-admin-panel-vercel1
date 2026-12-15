/** Mock data for WhatsApp Sales Worker mode — UI-only, no API. */

export type LeadStatus =
  | "New"
  | "Not Contacted"
  | "Contacted"
  | "Link Sent"
  | "Awaiting Booking"
  | "Verified Booked"
  | "Active Conversation"
  | "Qualified"
  | "Nurture"
  | "High Intent"
  | "Human Handoff"
  | "No Response"
  | "Closed"
  | "Opted Out";

/** Distinct from pipeline LeadStatus — booking evidence for ops. */
export type BookingState =
  | "none"
  | "link_sent"
  | "awaiting"
  | "verified"
  | "cancelled"
  | "rescheduled"
  | "invalid_link";

export type OwnerStatus = "assigned" | "missing" | "ambiguous" | "on_leave";

export type HandoffState = "none" | "pending" | "failed" | "success";

export type DataCompleteness = "complete" | "partial" | "unknown";

export type MetricCardState =
  | "ready"
  | "loading"
  | "empty"
  | "error"
  | "unavailable";

export type CampaignStatus =
  | "Draft"
  | "Scheduled"
  | "Active"
  | "Completed"
  | "Cancelled";

export type InterestLevel = "High" | "Medium" | "Low" | "Unknown";
export type Readiness = "Ready Now" | "Near Term" | "Exploring" | "Unknown";
export type MarketFocus = "UK" | "UAE" | "UK + UAE" | "Undecided";
export type OutreachMode = "Manual" | "Automatic";

export type WhatsAppMsgRole = "lead" | "joe" | "system";
export type WhatsAppMsgStatus = "sent" | "delivered" | "read";

export type WhatsAppThreadMessage = {
  id: string;
  leadId: string;
  role: WhatsAppMsgRole;
  body: string;
  at: string;
  status?: WhatsAppMsgStatus;
};

export type WhatsAppLead = {
  id: string;
  name: string;
  email: string;
  phone: string;
  market: MarketFocus;
  budget: number | null;
  interest: InterestLevel;
  readiness: Readiness;
  status: LeadStatus;
  source: string;
  assignedRep: string;
  conversationSummary: string;
  profileNotes: string;
  stage: string;
  qualificationPct: number;
  outreachNote: string;
  lastContactedAt: string | null;
  lastResponseAt: string | null;
  handoffRequested: boolean;
  whatsappConsent: boolean;
  optedOut: boolean;
  funding: string;
  timeline: string;
  preferredLocations: string[];
  /** Known vs missing qualification answers for detail UI. */
  completeness: DataCompleteness;
  inbound: boolean;
  hasConflict: boolean;
  conflictReason: string | null;
  ownerStatus: OwnerStatus;
  ownerName: string | null;
  bookingState: BookingState;
  bookingEvidence: string | null;
  handoffState: HandoffState;
  /** Resume automation only when authorised (demo gate). */
  canResumeAutomation: boolean;
  /** Model draft when the API sends one. Null when Joe did not return a draft. */
  suggestedReply?: string | null;
};

export type AudiencePreview = {
  total: number;
  matching: number;
  whatsappEligible: number;
  excludedNoConsent: number;
  optedOut: number;
  finalAudience: number;
};

export type WhatsAppWebinar = {
  id: string;
  title: string;
  market: string;
  scheduledAt: string;
  timezone: string;
  status: CampaignStatus;
  outreachMode: OutreachMode;
  relevantLeadIds: string[];
  engagement: {
    invited: number;
    opened: number;
    replied: number;
    registered: number;
    attended: number;
  };
  audience: AudiencePreview;
  suggestedCriteria: string[];
  description: string;
  url?: string;
  templateName?: string;
  templatePreview?: string;
  /** Outreach allowed only after relevance scope is approved. */
  relevanceApproved?: boolean;
  /** Per-lead explainable match reasons. */
  leadMatchReasons?: Record<string, string[]>;
};

export type UploadHistoryItem = {
  id: string;
  fileName: string;
  uploadedAt: string;
  uploadedBy: string;
  rowsTotal: number;
  rowsNew: number;
  rowsDuplicate: number;
  rowsInvalid: number;
  rowsConflict: number;
  rowsEligible: number;
  rowsExcluded: number;
  status: "Completed" | "Partial" | "Failed";
};

export type ImportRowIssue = {
  row: number;
  name: string;
  phone: string;
  kind: "invalid" | "duplicate" | "conflict";
  reason: string;
};

export type ImportWizardResult = {
  fileName: string;
  columnsDetected: string[];
  mapping: Record<string, string>;
  rowsTotal: number;
  rowsNew: number;
  rowsDuplicate: number;
  rowsInvalid: number;
  rowsConflict: number;
  rowsEligible: number;
  rowsExcluded: number;
  issues: ImportRowIssue[];
  templateId: string;
  status: UploadHistoryItem["status"];
};

export type MessageTemplate = {
  id: string;
  name: string;
  preview: string;
  approved: boolean;
};

export type KnowledgeDocStatus =
  | "approved"
  | "processing"
  | "failed"
  | "uploading";

export type KnowledgeDocument = {
  id: string;
  title: string;
  source: "upload" | "cms";
  status: KnowledgeDocStatus;
  uploadedAt: string;
  uploadedBy: string;
  sizeLabel: string;
  failureReason: string | null;
  progress: number | null;
};

export type CmsPropertySource = {
  id: string;
  label: string;
  lastSyncAt: string | null;
  freshness: "fresh" | "stale" | "unavailable" | "unknown";
  note: string;
  readOnly: true;
};

export type SendRecipientOutcome = {
  id: string;
  name: string;
  phone: string;
  outcome: "delivered" | "excluded" | "failed" | "skipped";
  reason: string;
  retryable: boolean;
};

export type LeadRecentEvent = {
  id: string;
  at: string;
  label: string;
  detail: string;
};

export type WorkerException = {
  id: string;
  leadId: string;
  leadName: string;
  kind:
    | "owner_missing"
    | "owner_ambiguous"
    | "owner_on_leave"
    | "invalid_link"
    | "handoff_pending"
    | "handoff_failed"
    | "transfer_pending"
    | "transfer_failed"
    | "booking_awaiting"
    | "opt_out";
  title: string;
  detail: string;
  evidence: string;
  authorisedCorrection: boolean;
};

export type OverviewMetric = {
  key: string;
  label: string;
  value: string;
  hint: string;
  tone?: "up" | "down" | "neutral";
  state?: MetricCardState;
};

export type ActivityItem = {
  id: string;
  leadId: string;
  leadName: string;
  initials: string;
  summary: string;
  at: string;
};

export const WORKER_NAME = "Joe - WhatsApp Sales";
export const INTERAKT_CONNECTED = true;

export const overviewMetrics: OverviewMetric[] = [
  { key: "total", label: "Total leads", value: "10", hint: "In lead pool" },
  { key: "new", label: "New / inbound", value: "2", hint: "Awaiting outreach", tone: "up" },
  { key: "contacted", label: "Contacted", value: "6", hint: "Business-initiated — not booked" },
  {
    key: "link_sent",
    label: "Link sent",
    value: "2",
    hint: "Booking link shared",
    tone: "up",
  },
  {
    key: "verified_booked",
    label: "Verified booked",
    value: "1",
    hint: "Evidence confirmed",
    tone: "up",
  },
  {
    key: "active",
    label: "Active conversations",
    value: "1",
    hint: "Live with Joe",
  },
  {
    key: "response",
    label: "Response rate",
    value: "71%",
    hint: "Of contacted",
    tone: "up",
  },
  {
    key: "high_intent",
    label: "High intent",
    value: "2",
    hint: "Ready for rep",
    tone: "up",
  },
  {
    key: "handoffs",
    label: "Human handoffs",
    value: "2",
    hint: "Pending / failed",
    tone: "down",
  },
  {
    key: "exceptions",
    label: "Routing exceptions",
    value: "3",
    hint: "Owner / link issues",
    tone: "down",
    state: "ready",
  },
];

/** Demo KPI state variants for design handover (toggleable on Overview). */
export const overviewMetricStateDemos: Record<
  MetricCardState,
  Partial<OverviewMetric>
> = {
  ready: {},
  loading: { value: "—", hint: "Loading…", state: "loading" },
  empty: { value: "0", hint: "No data in range", state: "empty" },
  error: { value: "—", hint: "Could not load", state: "error" },
  unavailable: {
    value: "—",
    hint: "Metric unavailable",
    state: "unavailable",
  },
};

/** Demo chart series — UI-only until WhatsApp worker APIs exist. */
export const engagementSeries = [
  { label: "W1", contacted: 4, responses: 2 },
  { label: "W2", contacted: 6, responses: 4 },
  { label: "W3", contacted: 5, responses: 3 },
  { label: "W4", contacted: 7, responses: 5 },
];

/** Tiny sparkline values for overview KPI cards. */
export const metricSparks: Record<string, number[]> = {
  total: [3, 4, 5, 6, 7, 9, 10],
  new: [0, 1, 0, 2, 1, 1, 2],
  contacted: [1, 2, 3, 4, 5, 5, 6],
  link_sent: [0, 0, 1, 1, 1, 2, 2],
  verified_booked: [0, 0, 0, 0, 0, 1, 1],
  active: [0, 1, 1, 0, 1, 1, 1],
  response: [40, 48, 55, 62, 58, 68, 71],
  high_intent: [0, 1, 1, 2, 2, 2, 2],
  handoffs: [0, 0, 1, 1, 1, 2, 2],
  exceptions: [0, 1, 1, 2, 2, 3, 3],
};

export const pipelineByStatus: { status: LeadStatus; count: number }[] = [
  { status: "Active Conversation", count: 1 },
  { status: "High Intent", count: 1 },
  { status: "Link Sent", count: 1 },
  { status: "Awaiting Booking", count: 1 },
  { status: "Verified Booked", count: 1 },
  { status: "Human Handoff", count: 1 },
  { status: "Contacted", count: 1 },
  { status: "Nurture", count: 1 },
  { status: "No Response", count: 1 },
  { status: "Not Contacted", count: 1 },
  { status: "Opted Out", count: 1 },
];

export const whatsappActivitySeries = [
  { label: "Mon", responses: 6, highIntent: 2 },
  { label: "Tue", responses: 8, highIntent: 3 },
  { label: "Wed", responses: 5, highIntent: 1 },
  { label: "Thu", responses: 9, highIntent: 4 },
  { label: "Fri", responses: 7, highIntent: 3 },
  { label: "Sat", responses: 4, highIntent: 2 },
  { label: "Sun", responses: 3, highIntent: 1 },
];

export const marketInterest = [
  { market: "UK", pct: 48, count: 42 },
  { market: "UAE", pct: 32, count: 28 },
  { market: "UK + UAE", pct: 13, count: 11 },
  { market: "Undecided", pct: 8, count: 7 },
];

export const whatsappLeads: WhatsAppLead[] = [
  {
    id: "lead-sarah",
    name: "Sarah Jones",
    email: "sarah.jones@example.com",
    phone: "+447700900123",
    market: "UK",
    budget: 250_000,
    interest: "High",
    readiness: "Near Term",
    status: "Active Conversation",
    source: "How to Invest in UK Property",
    assignedRep: "Johnny Conran",
    conversationSummary:
      "Discussing Birmingham stock and mortgage eligibility ahead of the September UK webinar.",
    profileNotes:
      "Interested in Birmingham property. Mortgage-funded. Budget around £250k and expects to invest within four months. Responded positively to UK webinar campaign.",
    stage: "Qualification - budget & location",
    qualificationPct: 65,
    outreachNote: "Entered qualification",
    lastContactedAt: "2026-09-03T19:30:00Z",
    lastResponseAt: "2026-09-03T20:01:00Z",
    handoffRequested: false,
    whatsappConsent: true,
    optedOut: false,
    funding: "Mortgage",
    timeline: "Within 4 months",
    preferredLocations: ["Birmingham", "Midlands"],
    completeness: "complete",
    inbound: false,
    hasConflict: false,
    conflictReason: null,
    ownerStatus: "assigned",
    ownerName: "Johnny Conran",
    bookingState: "none",
    bookingEvidence: null,
    handoffState: "none",
    canResumeAutomation: false,
  },
  {
    id: "lead-priya",
    name: "Priya Patel",
    email: "priya.patel@example.com",
    phone: "+447711223344",
    market: "UK",
    budget: 180_000,
    interest: "High",
    readiness: "Ready Now",
    status: "Link Sent",
    source: "Birmingham Investment Opportunities",
    assignedRep: "Johnny Conran",
    conversationSummary:
      "High intent — booking link sent for Leeds consultation; awaiting calendar confirmation.",
    profileNotes:
      "Strong interest in Leeds yield stock. Booking link shared. Budget flexible around £180k with deposit ready.",
    stage: "Link sent — await booking",
    qualificationPct: 82,
    outreachNote: "Booking link sent",
    lastContactedAt: "2026-09-04T13:10:00Z",
    lastResponseAt: "2026-09-04T14:40:00Z",
    handoffRequested: false,
    whatsappConsent: true,
    optedOut: false,
    funding: "Cash + mortgage",
    timeline: "Within 2 months",
    preferredLocations: ["Leeds", "Yorkshire"],
    completeness: "complete",
    inbound: false,
    hasConflict: false,
    conflictReason: null,
    ownerStatus: "assigned",
    ownerName: "Johnny Conran",
    bookingState: "link_sent",
    bookingEvidence: "Interakt template ‘ConsultLink_UK’ delivered 4 Sep 14:42",
    handoffState: "none",
    canResumeAutomation: false,
  },
  {
    id: "lead-elena",
    name: "Elena Rossi",
    email: "elena.rossi@example.com",
    phone: "+447700333444",
    market: "UK",
    budget: 220_000,
    interest: "Medium",
    readiness: "Near Term",
    status: "Human Handoff",
    source: "How to Invest in UK Property",
    assignedRep: "Johnny Conran",
    conversationSummary:
      "Requested a human advisor — handoff pending; automation paused until authorised resume.",
    profileNotes:
      "Overseas buyer based in Milan. Prefers speaking with a human about tax and remittance before continuing WhatsApp automation.",
    stage: "Human handoff",
    qualificationPct: 55,
    outreachNote: "Automation paused",
    lastContactedAt: "2026-09-02T20:40:00Z",
    lastResponseAt: "2026-09-02T21:12:00Z",
    handoffRequested: true,
    whatsappConsent: true,
    optedOut: false,
    funding: "Cash",
    timeline: "3–6 months",
    preferredLocations: ["Manchester", "London"],
    completeness: "partial",
    inbound: false,
    hasConflict: false,
    conflictReason: null,
    ownerStatus: "on_leave",
    ownerName: "Johnny Conran",
    bookingState: "none",
    bookingEvidence: null,
    handoffState: "pending",
    canResumeAutomation: true,
  },
  {
    id: "lead-fatima",
    name: "Fatima Al-Sayed",
    email: "fatima.alsayed@example.com",
    phone: "+447700777888",
    market: "UK",
    budget: 320_000,
    interest: "High",
    readiness: "Ready Now",
    status: "Verified Booked",
    source: "How to Invest in UK Property",
    assignedRep: "Johnny Conran",
    conversationSummary:
      "Verified booked — Birmingham consultation confirmed with calendar evidence.",
    profileNotes:
      "Cash buyer targeting Birmingham. Consultation verified booked with Johnny. Strong fit for off-plan and completed stock.",
    stage: "Verified booked",
    qualificationPct: 90,
    outreachNote: "Verified consultation",
    lastContactedAt: "2026-09-05T13:20:00Z",
    lastResponseAt: "2026-09-05T14:05:00Z",
    handoffRequested: false,
    whatsappConsent: true,
    optedOut: false,
    funding: "Cash",
    timeline: "Immediate",
    preferredLocations: ["Birmingham"],
    completeness: "complete",
    inbound: false,
    hasConflict: false,
    conflictReason: null,
    ownerStatus: "assigned",
    ownerName: "Johnny Conran",
    bookingState: "verified",
    bookingEvidence: "Calendar invite accepted · Johnny Conran · 8 Sep 10:00 BST",
    handoffState: "success",
    canResumeAutomation: false,
  },
  {
    id: "lead-ahmed",
    name: "Ahmed Hassan",
    email: "ahmed.hassan@example.com",
    phone: "+971501234567",
    market: "UAE",
    budget: 400_000,
    interest: "Medium",
    readiness: "Exploring",
    status: "Contacted",
    source: "External ad",
    assignedRep: "Amelia Hart",
    conversationSummary:
      "Contacted on nurture cadence — researching Dubai cash purchases (not link sent / not booked).",
    profileNotes:
      "UAE-based cash buyer exploring Dubai off-plan. Not ready for heavy outreach; prefer nurture cadence.",
    stage: "Nurture",
    qualificationPct: 40,
    outreachNote: "Light nurture",
    lastContactedAt: "2026-09-01T15:00:00Z",
    lastResponseAt: "2026-09-01T16:20:00Z",
    handoffRequested: false,
    whatsappConsent: true,
    optedOut: false,
    funding: "Cash",
    timeline: "6–12 months",
    preferredLocations: ["Dubai", "Abu Dhabi"],
    completeness: "partial",
    inbound: false,
    hasConflict: false,
    conflictReason: null,
    ownerStatus: "assigned",
    ownerName: "Amelia Hart",
    bookingState: "none",
    bookingEvidence: null,
    handoffState: "none",
    canResumeAutomation: false,
  },
  {
    id: "lead-james",
    name: "James Okafor",
    email: "james.okafor@example.com",
    phone: "+447700111222",
    market: "UK",
    budget: null,
    interest: "Unknown",
    readiness: "Unknown",
    status: "Not Contacted",
    source: "Spreadsheet upload",
    assignedRep: "Amelia Hart",
    conversationSummary: "Imported lead — partial data; no outreach yet.",
    profileNotes:
      "Imported from September lead sheet. Phone valid; email pending verification. No conversation started.",
    stage: "New import",
    qualificationPct: 5,
    outreachNote: "Awaiting first touch",
    lastContactedAt: null,
    lastResponseAt: null,
    handoffRequested: false,
    whatsappConsent: true,
    optedOut: false,
    funding: "Unknown",
    timeline: "Unknown",
    preferredLocations: [],
    completeness: "unknown",
    inbound: false,
    hasConflict: true,
    conflictReason: "Phone matches existing CRM contact under a different email",
    ownerStatus: "missing",
    ownerName: null,
    bookingState: "none",
    bookingEvidence: null,
    handoffState: "none",
    canResumeAutomation: false,
  },
  {
    id: "lead-tom",
    name: "Tom Baker",
    email: "tom.baker@example.com",
    phone: "+447700555666",
    market: "UK",
    budget: 150_000,
    interest: "Low",
    readiness: "Exploring",
    status: "Opted Out",
    source: "External ad",
    assignedRep: "Amelia Hart",
    conversationSummary: "Opted out — excluded from further WhatsApp outreach.",
    profileNotes: "Explicitly opted out of WhatsApp messaging. Keep in CRM only.",
    stage: "Opted out",
    qualificationPct: 10,
    outreachNote: "Do not contact via WhatsApp",
    lastContactedAt: "2026-08-20T16:30:00Z",
    lastResponseAt: "2026-08-20T17:00:00Z",
    handoffRequested: false,
    whatsappConsent: false,
    optedOut: true,
    funding: "Mortgage",
    timeline: "Unknown",
    preferredLocations: ["London"],
    completeness: "partial",
    inbound: false,
    hasConflict: false,
    conflictReason: null,
    ownerStatus: "assigned",
    ownerName: "Amelia Hart",
    bookingState: "none",
    bookingEvidence: null,
    handoffState: "none",
    canResumeAutomation: false,
  },
  {
    id: "lead-chris",
    name: "Chris Nguyen",
    email: "chris.nguyen@example.com",
    phone: "+447700999000",
    market: "UK",
    budget: 500_000,
    interest: "Medium",
    readiness: "Exploring",
    status: "No Response",
    source: "Organic inbound",
    assignedRep: "Amelia Hart",
    conversationSummary:
      "Inbound lead — no reply after first qualification opener about London.",
    profileNotes:
      "Inbound interest in London stock at £500k. No reply after opener; schedule a polite follow-up.",
    stage: "Follow-up due",
    qualificationPct: 25,
    outreachNote: "No reply",
    lastContactedAt: "2026-08-28T22:00:00Z",
    lastResponseAt: null,
    handoffRequested: false,
    whatsappConsent: true,
    optedOut: false,
    funding: "Cash + mortgage",
    timeline: "6 months",
    preferredLocations: ["London"],
    completeness: "partial",
    inbound: true,
    hasConflict: false,
    conflictReason: null,
    ownerStatus: "assigned",
    ownerName: "Amelia Hart",
    bookingState: "none",
    bookingEvidence: null,
    handoffState: "none",
    canResumeAutomation: false,
  },
  {
    id: "lead-maya",
    name: "Maya Chen",
    email: "maya.chen@example.com",
    phone: "+447700222333",
    market: "UK",
    budget: 275_000,
    interest: "High",
    readiness: "Ready Now",
    status: "Awaiting Booking",
    source: "Organic inbound",
    assignedRep: "Amelia Hart",
    conversationSummary:
      "Awaiting booking — link opened; calendar not yet confirmed.",
    profileNotes:
      "Inbound UK buyer. Link sent and opened; waiting for verified calendar booking before marking booked.",
    stage: "Awaiting booking",
    qualificationPct: 78,
    outreachNote: "Awaiting calendar confirm",
    lastContactedAt: "2026-09-06T11:00:00Z",
    lastResponseAt: "2026-09-06T11:20:00Z",
    handoffRequested: false,
    whatsappConsent: true,
    optedOut: false,
    funding: "Mortgage",
    timeline: "Within 3 months",
    preferredLocations: ["Manchester"],
    completeness: "complete",
    inbound: true,
    hasConflict: false,
    conflictReason: null,
    ownerStatus: "ambiguous",
    ownerName: null,
    bookingState: "awaiting",
    bookingEvidence: "Link opened 6 Sep 11:18 — no calendar accept yet",
    handoffState: "none",
    canResumeAutomation: false,
  },
  {
    id: "lead-omar",
    name: "Omar Khalid",
    email: "omar.khalid@example.com",
    phone: "+971509998877",
    market: "UAE",
    budget: 550_000,
    interest: "High",
    readiness: "Near Term",
    status: "High Intent",
    source: "Dubai Property Market Briefing",
    assignedRep: "Amelia Hart",
    conversationSummary:
      "High intent UAE buyer — invalid booking link; needs authorised correction.",
    profileNotes:
      "Cash buyer for Dubai. Booking link returned 404. Owner on leave; correction route authorised for ops lead.",
    stage: "Invalid booking link",
    qualificationPct: 70,
    outreachNote: "Fix booking link",
    lastContactedAt: "2026-09-06T09:00:00Z",
    lastResponseAt: "2026-09-06T09:40:00Z",
    handoffRequested: true,
    whatsappConsent: true,
    optedOut: false,
    funding: "Cash",
    timeline: "Within 4 months",
    preferredLocations: ["Dubai"],
    completeness: "complete",
    inbound: false,
    hasConflict: false,
    conflictReason: null,
    ownerStatus: "on_leave",
    ownerName: "Amelia Hart",
    bookingState: "invalid_link",
    bookingEvidence: "Link error 404 · template ConsultLink_UAE expired",
    handoffState: "failed",
    canResumeAutomation: true,
  },
];

export const recentActivity: ActivityItem[] = [
  {
    id: "act-1",
    leadId: "lead-fatima",
    leadName: "Fatima Al-Sayed",
    initials: "FA",
    summary: "Verified booked — Birmingham consultation confirmed with evidence.",
    at: "2026-09-05T14:05:00Z",
  },
  {
    id: "act-2",
    leadId: "lead-priya",
    leadName: "Priya Patel",
    initials: "PP",
    summary:
      "High intent - requesting an advisor call on Leeds stock within 2 months.",
    at: "2026-09-04T14:40:00Z",
  },
  {
    id: "act-3",
    leadId: "lead-sarah",
    leadName: "Sarah Jones",
    initials: "SJ",
    summary:
      "Discussing Birmingham stock and mortgage eligibility ahead of the September UK webinar.",
    at: "2026-09-03T20:01:00Z",
  },
  {
    id: "act-4",
    leadId: "lead-elena",
    leadName: "Elena Rossi",
    initials: "ER",
    summary: "Requested a human advisor - automation paused until resume.",
    at: "2026-09-02T21:12:00Z",
  },
  {
    id: "act-5",
    leadId: "lead-ahmed",
    leadName: "Ahmed Hassan",
    initials: "AH",
    summary:
      "On a light nurture cadence while he researches Dubai cash purchases.",
    at: "2026-09-01T16:20:00Z",
  },
  {
    id: "act-6",
    leadId: "lead-chris",
    leadName: "Chris Nguyen",
    initials: "CN",
    summary: "No reply after first qualification opener about London.",
    at: "2026-08-28T23:00:00Z",
  },
];

function audienceFromLeads(ids: string[]): AudiencePreview {
  const matched = whatsappLeads.filter((l) => ids.includes(l.id));
  const total = whatsappLeads.length;
  const matching = matched.length;
  const optedOut = matched.filter((l) => l.optedOut).length;
  const excludedNoConsent = matched.filter(
    (l) => !l.whatsappConsent && !l.optedOut,
  ).length;
  const whatsappEligible = matched.filter(
    (l) => l.whatsappConsent && !l.optedOut,
  ).length;
  return {
    total,
    matching,
    whatsappEligible,
    excludedNoConsent,
    optedOut,
    finalAudience: whatsappEligible,
  };
}

export const whatsappWebinars: WhatsAppWebinar[] = [
  {
    id: "web-uk-invest",
    title: "How to Invest in UK Property",
    market: "UK",
    scheduledAt: "2026-09-18T18:00:00+01:00",
    timezone: "GMT+1",
    status: "Scheduled",
    outreachMode: "Manual",
    relevantLeadIds: [
      "lead-sarah",
      "lead-elena",
      "lead-fatima",
      "lead-james",
      "lead-chris",
      "lead-priya",
    ],
    engagement: {
      invited: 48,
      opened: 31,
      replied: 18,
      registered: 12,
      attended: 0,
    },
    audience: audienceFromLeads([
      "lead-sarah",
      "lead-elena",
      "lead-fatima",
      "lead-james",
      "lead-chris",
      "lead-priya",
    ]),
    suggestedCriteria: [
      "Market focus: UK",
      "Interest: High or Medium",
      "WhatsApp consent: yes",
      "Status not Opted Out",
    ],
    description:
      "Introductory session covering UK regions, yields, and first-time investor pathways.",
  },
  {
    id: "web-bham",
    title: "Birmingham Investment Opportunities",
    market: "UK",
    scheduledAt: "2026-10-02T17:30:00+01:00",
    timezone: "GMT+1",
    status: "Draft",
    outreachMode: "Automatic",
    relevantLeadIds: ["lead-sarah", "lead-fatima"],
    engagement: {
      invited: 0,
      opened: 0,
      replied: 0,
      registered: 0,
      attended: 0,
    },
    audience: audienceFromLeads(["lead-sarah", "lead-fatima"]),
    suggestedCriteria: [
      "Preferred locations include Birmingham",
      "Budget ≥ £200k",
      "Readiness: Near Term or Ready Now",
    ],
    description:
      "Deep dive into Birmingham regeneration schemes and Joseph Mews stock.",
  },
  {
    id: "web-dubai",
    title: "Dubai Property Market Briefing",
    market: "UAE",
    scheduledAt: "2026-10-16T19:00:00+04:00",
    timezone: "GST",
    status: "Scheduled",
    outreachMode: "Manual",
    relevantLeadIds: ["lead-ahmed"],
    engagement: {
      invited: 22,
      opened: 14,
      replied: 6,
      registered: 4,
      attended: 0,
    },
    audience: audienceFromLeads(["lead-ahmed"]),
    suggestedCriteria: [
      "Market focus: UAE",
      "Funding: Cash",
      "WhatsApp eligible",
    ],
    description: "Off-plan and ready stock briefing for UAE-based buyers.",
  },
  {
    id: "web-leeds",
    title: "Leeds & Yorkshire Yield Walkthrough",
    market: "UK",
    scheduledAt: "2026-11-05T18:30:00Z",
    timezone: "GMT",
    status: "Active",
    outreachMode: "Automatic",
    relevantLeadIds: ["lead-priya", "lead-james", "lead-chris"],
    engagement: {
      invited: 36,
      opened: 21,
      replied: 11,
      registered: 8,
      attended: 0,
    },
    audience: audienceFromLeads(["lead-priya", "lead-james", "lead-chris"]),
    suggestedCriteria: [
      "Preferred locations: Leeds / Yorkshire",
      "Interest High or Medium",
      "Not Opted Out",
    ],
    description: "Yield-focused walkthrough of Leeds and Yorkshire inventory.",
  },
  {
    id: "web-uk-uae",
    title: "UK vs UAE: Where to Deploy Capital",
    market: "UK + UAE",
    scheduledAt: "2026-11-20T17:00:00Z",
    timezone: "GMT",
    status: "Draft",
    outreachMode: "Manual",
    relevantLeadIds: ["lead-ahmed", "lead-elena", "lead-chris", "lead-sarah"],
    engagement: {
      invited: 0,
      opened: 0,
      replied: 0,
      registered: 0,
      attended: 0,
    },
    audience: audienceFromLeads([
      "lead-ahmed",
      "lead-elena",
      "lead-chris",
      "lead-sarah",
    ]),
    suggestedCriteria: [
      "Market: UK, UAE, or UK + UAE",
      "Budget ≥ £200k",
      "Exploring or Near Term readiness",
    ],
    description:
      "Comparative session for investors weighing UK and UAE allocation.",
  },
  {
    id: "web-starter",
    title: "First-Time Investor Starter Session",
    market: "UK",
    scheduledAt: "2026-12-04T18:00:00Z",
    timezone: "GMT",
    status: "Scheduled",
    outreachMode: "Automatic",
    relevantLeadIds: ["lead-james", "lead-tom", "lead-chris"],
    engagement: {
      invited: 40,
      opened: 18,
      replied: 7,
      registered: 5,
      attended: 0,
    },
    audience: audienceFromLeads(["lead-james", "lead-chris"]),
    suggestedCriteria: [
      "Status: New / Not Contacted / Exploring",
      "First-time investor signals",
      "WhatsApp consent",
    ],
    description: "Friendly intro for first-time UK property investors.",
  },
  {
    id: "web-manc",
    title: "Manchester Regeneration Spotlight",
    market: "UK",
    scheduledAt: "2026-12-11T18:00:00Z",
    timezone: "GMT",
    status: "Scheduled",
    outreachMode: "Manual",
    relevantLeadIds: ["lead-elena", "lead-sarah", "lead-fatima"],
    engagement: {
      invited: 28,
      opened: 16,
      replied: 9,
      registered: 6,
      attended: 0,
    },
    audience: audienceFromLeads(["lead-elena", "lead-sarah", "lead-fatima"]),
    suggestedCriteria: [
      "Preferred locations include Manchester",
      "Interest Medium+",
      "Not Opted Out",
    ],
    description: "Manchester schemes and regeneration narrative for investors.",
  },
  {
    id: "web-auh",
    title: "Abu Dhabi Off-Plan Masterclass",
    market: "UAE",
    scheduledAt: "2026-12-18T20:00:00+04:00",
    timezone: "GST",
    status: "Draft",
    outreachMode: "Automatic",
    relevantLeadIds: ["lead-ahmed"],
    engagement: {
      invited: 0,
      opened: 0,
      replied: 0,
      registered: 0,
      attended: 0,
    },
    audience: audienceFromLeads(["lead-ahmed"]),
    suggestedCriteria: [
      "Market: UAE",
      "Cash buyers preferred",
      "WhatsApp eligible",
    ],
    description: "Off-plan masterclass focused on Abu Dhabi opportunities.",
  },
  {
    id: "web-portfolio",
    title: "Portfolio Review Clinic",
    market: "UK",
    scheduledAt: "2027-01-08T17:30:00Z",
    timezone: "GMT",
    status: "Scheduled",
    outreachMode: "Manual",
    relevantLeadIds: ["lead-fatima", "lead-chris", "lead-priya"],
    engagement: {
      invited: 20,
      opened: 12,
      replied: 8,
      registered: 5,
      attended: 0,
    },
    audience: audienceFromLeads(["lead-fatima", "lead-chris", "lead-priya"]),
    suggestedCriteria: [
      "Qualified or High Intent",
      "Budget ≥ £180k",
      "Active conversation history",
    ],
    description: "Clinic-style session for investors reviewing portfolio fit.",
  },
  {
    id: "web-tax",
    title: "Tax & Structuring for Overseas Buyers",
    market: "UK",
    scheduledAt: "2027-01-15T12:00:00Z",
    timezone: "GMT",
    status: "Scheduled",
    outreachMode: "Automatic",
    relevantLeadIds: ["lead-elena", "lead-ahmed", "lead-fatima", "lead-chris"],
    engagement: {
      invited: 34,
      opened: 19,
      replied: 10,
      registered: 7,
      attended: 0,
    },
    audience: audienceFromLeads([
      "lead-elena",
      "lead-ahmed",
      "lead-fatima",
      "lead-chris",
    ]),
    suggestedCriteria: [
      "Overseas / remittance questions",
      "Market UK or UAE",
      "Handoff or High Intent preferred",
    ],
    description:
      "Tax and structuring overview for overseas buyers entering UK stock.",
  },
  {
    id: "web-completed-demo",
    title: "Spring Investor Roundtable (past)",
    market: "UK",
    scheduledAt: "2026-03-12T18:00:00Z",
    timezone: "GMT",
    status: "Completed",
    outreachMode: "Manual",
    relevantLeadIds: ["lead-sarah", "lead-fatima"],
    engagement: {
      invited: 55,
      opened: 40,
      replied: 22,
      registered: 18,
      attended: 14,
    },
    audience: audienceFromLeads(["lead-sarah", "lead-fatima"]),
    suggestedCriteria: ["Historical — completed campaign"],
    description: "Completed spring roundtable used for engagement baselines.",
  },
  {
    id: "web-cancelled-demo",
    title: "Cancelled Soft Launch Briefing",
    market: "UK",
    scheduledAt: "2026-08-01T17:00:00Z",
    timezone: "GMT",
    status: "Cancelled",
    outreachMode: "Automatic",
    relevantLeadIds: [],
    engagement: {
      invited: 10,
      opened: 2,
      replied: 0,
      registered: 0,
      attended: 0,
    },
    audience: audienceFromLeads([]),
    suggestedCriteria: [],
    description: "Cancelled before outreach — kept for status demo.",
  },
];

export const uploadHistorySeed: UploadHistoryItem[] = [
  {
    id: "up-1",
    fileName: "september-leads.xlsx",
    uploadedAt: "2026-09-01T10:15:00Z",
    uploadedBy: "Amelia Hart",
    rowsTotal: 42,
    rowsNew: 28,
    rowsDuplicate: 10,
    rowsInvalid: 4,
    rowsConflict: 2,
    rowsEligible: 24,
    rowsExcluded: 4,
    status: "Partial",
  },
  {
    id: "up-2",
    fileName: "webinar-registrants-uk.csv",
    uploadedAt: "2026-08-22T14:40:00Z",
    uploadedBy: "Johnny Conran",
    rowsTotal: 65,
    rowsNew: 51,
    rowsDuplicate: 12,
    rowsInvalid: 2,
    rowsConflict: 0,
    rowsEligible: 48,
    rowsExcluded: 3,
    status: "Completed",
  },
  {
    id: "up-3",
    fileName: "uae-cash-buyers.xlsx",
    uploadedAt: "2026-08-10T09:05:00Z",
    uploadedBy: "Amelia Hart",
    rowsTotal: 18,
    rowsNew: 15,
    rowsDuplicate: 3,
    rowsInvalid: 0,
    rowsConflict: 1,
    rowsEligible: 14,
    rowsExcluded: 1,
    status: "Completed",
  },
];

export const messageTemplates: MessageTemplate[] = [
  {
    id: "tpl-intro",
    name: "UK_Intro_Opener",
    preview:
      "Hi {{name}}, it's Joe from Joseph Mews. You asked about UK property — happy to share a short briefing if useful.",
    approved: true,
  },
  {
    id: "tpl-webinar",
    name: "WebinarInvite_V1",
    preview:
      "Hi {{name}}, you're invited to {{webinar_title}} on {{date}}. Reply YES to register or tap the link: {{url}}",
    approved: true,
  },
  {
    id: "tpl-consult",
    name: "ConsultLink_UK",
    preview:
      "Hi {{name}}, here's {{rep}}'s booking link for a consultation: {{booking_url}}",
    approved: true,
  },
];

export const knowledgeDocuments: KnowledgeDocument[] = [
  {
    id: "kb-1",
    title: "UK investor FAQ (approved)",
    source: "upload",
    status: "approved",
    uploadedAt: "2026-09-01T09:00:00Z",
    uploadedBy: "Amelia Hart",
    sizeLabel: "240 KB",
    failureReason: null,
    progress: null,
  },
  {
    id: "kb-2",
    title: "Birmingham stock brief.pdf",
    source: "upload",
    status: "processing",
    uploadedAt: "2026-09-06T08:30:00Z",
    uploadedBy: "You",
    sizeLabel: "1.2 MB",
    failureReason: null,
    progress: 62,
  },
  {
    id: "kb-3",
    title: "Dubai yields draft.docx",
    source: "upload",
    status: "failed",
    uploadedAt: "2026-09-05T16:10:00Z",
    uploadedBy: "Johnny Conran",
    sizeLabel: "880 KB",
    failureReason: "Unsupported format — convert to PDF or Markdown",
    progress: null,
  },
  {
    id: "kb-4",
    title: "UAE off-plan talking points",
    source: "upload",
    status: "uploading",
    uploadedAt: "2026-09-06T12:00:00Z",
    uploadedBy: "You",
    sizeLabel: "410 KB",
    failureReason: null,
    progress: 28,
  },
];

export const cmsPropertySources: CmsPropertySource[] = [
  {
    id: "cms-uk",
    label: "UK property CMS",
    lastSyncAt: "2026-09-06T06:00:00Z",
    freshness: "fresh",
    note: "Read-only mirror of published listings. Not a live inventory claim.",
    readOnly: true,
  },
  {
    id: "cms-uae",
    label: "UAE property CMS",
    lastSyncAt: "2026-09-04T18:00:00Z",
    freshness: "stale",
    note: "Last sync >24h ago. Treat prices and availability as indicative only.",
    readOnly: true,
  },
  {
    id: "cms-dev",
    label: "Developments CMS",
    lastSyncAt: null,
    freshness: "unavailable",
    note: "Source unavailable — sync paused. No live availability claims.",
    readOnly: true,
  },
  {
    id: "cms-signals",
    label: "Signals CMS bridge",
    lastSyncAt: null,
    freshness: "unknown",
    note: "Freshness unknown — backend did not return a sync timestamp. Do not invent one.",
    readOnly: true,
  },
];

export function mockSendOutcomes(
  eligible: number,
  excluded: number,
): SendRecipientOutcome[] {
  const rows: SendRecipientOutcome[] = [];
  for (let i = 0; i < Math.min(eligible, 5); i++) {
    rows.push({
      id: `out-ok-${i}`,
      name: `Eligible lead ${i + 1}`,
      phone: `+44770010${100 + i}`,
      outcome: i === eligible - 1 && eligible > 2 ? "failed" : "delivered",
      reason:
        i === eligible - 1 && eligible > 2
          ? "Provider timeout"
          : "Template delivered",
      retryable: i === eligible - 1 && eligible > 2,
    });
  }
  for (let i = 0; i < Math.min(excluded, 3); i++) {
    rows.push({
      id: `out-ex-${i}`,
      name: `Excluded lead ${i + 1}`,
      phone: `+44770020${100 + i}`,
      outcome: "excluded",
      reason: i % 2 === 0 ? "Opted out" : "No WhatsApp consent",
      retryable: false,
    });
  }
  return rows;
}

export const leadRecentEvents: Record<string, LeadRecentEvent[]> = {
  "lead-priya": [
    {
      id: "ev-p1",
      at: "2026-09-04T14:42:00Z",
      label: "Link sent",
      detail: "ConsultLink_UK delivered — not verified booked",
    },
    {
      id: "ev-p2",
      at: "2026-09-04T14:40:00Z",
      label: "High intent reply",
      detail: "Requested advisor call within 2 months",
    },
  ],
  "lead-fatima": [
    {
      id: "ev-f1",
      at: "2026-09-05T14:06:00Z",
      label: "Verified booked",
      detail: "Calendar accept · Johnny Conran · 8 Sep 10:00 BST",
    },
    {
      id: "ev-f2",
      at: "2026-09-05T13:20:00Z",
      label: "Link sent",
      detail: "Preceded verified booking — kept distinct in timeline",
    },
  ],
  "lead-elena": [
    {
      id: "ev-e1",
      at: "2026-09-02T21:13:00Z",
      label: "Handoff pending",
      detail: "Automation paused until authorised resume",
    },
  ],
  "lead-omar": [
    {
      id: "ev-o1",
      at: "2026-09-06T09:45:00Z",
      label: "Transfer failed",
      detail: "Handoff to on-leave owner could not complete",
    },
    {
      id: "ev-o2",
      at: "2026-09-06T09:40:00Z",
      label: "Invalid link",
      detail: "ConsultLink_UAE 404",
    },
  ],
  "lead-maya": [
    {
      id: "ev-m1",
      at: "2026-09-06T11:18:00Z",
      label: "Awaiting booking",
      detail: "Link opened — calendar not confirmed",
    },
  ],
};

export const workerExceptions: WorkerException[] = [
  {
    id: "ex-1",
    leadId: "lead-james",
    leadName: "James Okafor",
    kind: "owner_missing",
    title: "Owner missing",
    detail: "No assigned owner after import conflict review.",
    evidence: "Import conflict · phone match without owner",
    authorisedCorrection: true,
  },
  {
    id: "ex-2",
    leadId: "lead-maya",
    leadName: "Maya Chen",
    kind: "owner_ambiguous",
    title: "Ambiguous owner",
    detail: "Two reps matched inbound routing rules.",
    evidence: "Awaiting booking · dual-match Johnny / Amelia",
    authorisedCorrection: true,
  },
  {
    id: "ex-3",
    leadId: "lead-omar",
    leadName: "Omar Khalid",
    kind: "invalid_link",
    title: "Invalid booking link",
    detail: "Consult link returned 404; owner on leave.",
    evidence: "Template ConsultLink_UAE expired",
    authorisedCorrection: true,
  },
  {
    id: "ex-4",
    leadId: "lead-elena",
    leadName: "Elena Rossi",
    kind: "handoff_pending",
    title: "Handoff pending",
    detail: "Human handoff requested; owner on leave.",
    evidence: "Automation paused · awaiting accept",
    authorisedCorrection: true,
  },
  {
    id: "ex-5",
    leadId: "lead-omar",
    leadName: "Omar Khalid",
    kind: "handoff_failed",
    title: "Handoff failed",
    detail: "Handoff to on-leave owner could not complete.",
    evidence: "Retry blocked until owner corrected",
    authorisedCorrection: true,
  },
  {
    id: "ex-5b",
    leadId: "lead-omar",
    leadName: "Omar Khalid",
    kind: "transfer_failed",
    title: "Transfer failed",
    detail: "Agent transfer pending then failed — automation remains paused.",
    evidence: "Transfer queue rejected · owner on leave",
    authorisedCorrection: true,
  },
  {
    id: "ex-6",
    leadId: "lead-tom",
    leadName: "Tom Baker",
    kind: "opt_out",
    title: "Opt-out visible",
    detail: "Lead opted out — no resume or outbound. Non-overridable.",
    evidence: "STOP message 20 Aug 17:00",
    authorisedCorrection: false,
  },
  {
    id: "ex-7",
    leadId: "lead-elena",
    leadName: "Elena Rossi",
    kind: "transfer_pending",
    title: "Transfer pending",
    detail: "Human takeover requested; transfer to Johnny still pending.",
    evidence: "Automation paused via handoff — resume only if authorised",
    authorisedCorrection: true,
  },
];

/** Per-webinar enrichment for relevance UI (demo). */
export const webinarContextExtras: Record<
  string,
  {
    url: string;
    templateName: string;
    templatePreview: string;
    relevanceApproved: boolean;
    leadMatchReasons: Record<string, string[]>;
  }
> = {
  "web-uk-invest": {
    url: "https://events.josephmews.com/uk-invest-sep",
    templateName: "WebinarInvite_V1",
    templatePreview: messageTemplates[1]!.preview,
    relevanceApproved: true,
    leadMatchReasons: {
      "lead-sarah": ["Market UK", "High interest", "WhatsApp eligible"],
      "lead-elena": ["Market UK", "Preferred Manchester/London"],
      "lead-fatima": ["Market UK", "Verified booked — still relevant"],
      "lead-james": ["Market UK", "Not contacted import"],
      "lead-chris": ["Inbound UK", "London preference"],
      "lead-priya": ["Market UK", "High intent / link sent"],
    },
  },
  "web-bham": {
    url: "https://events.josephmews.com/birmingham-oct",
    templateName: "WebinarInvite_V1",
    templatePreview: messageTemplates[1]!.preview,
    relevanceApproved: false,
    leadMatchReasons: {
      "lead-sarah": ["Preferred Birmingham", "Budget ≥ £200k"],
      "lead-fatima": ["Preferred Birmingham", "Ready Now"],
    },
  },
  "web-cancelled-demo": {
    url: "",
    templateName: "WebinarInvite_V1",
    templatePreview: messageTemplates[1]!.preview,
    relevanceApproved: false,
    leadMatchReasons: {},
  },
};

export const importFieldOptions = [
  "Ignore",
  "Full name",
  "Email",
  "Phone",
  "Market",
  "Budget",
  "Source",
  "Consent",
] as const;

export const defaultImportMapping: Record<string, string> = {
  name: "Full name",
  email: "Email",
  mobile: "Phone",
  market: "Market",
  budget: "Budget",
  source: "Source",
  consent: "Consent",
  notes: "Ignore",
};

export const whatsappThreads: WhatsAppThreadMessage[] = [
  // Sarah Jones — active Birmingham / mortgage qualification
  {
    id: "msg-sarah-1",
    leadId: "lead-sarah",
    role: "joe",
    body: "Hi Sarah, it's Joe from Joseph Mews. You registered for How to Invest in UK Property — happy to help you look at Birmingham stock if that's still of interest.",
    at: "2026-09-03T18:42:00Z",
    status: "read",
  },
  {
    id: "msg-sarah-2",
    leadId: "lead-sarah",
    role: "lead",
    body: "Hi Joe, yes — Birmingham and the Midlands. Budget is around £250k and I'd need a mortgage.",
    at: "2026-09-03T18:51:00Z",
  },
  {
    id: "msg-sarah-3",
    leadId: "lead-sarah",
    role: "joe",
    body: "That's a strong fit. Timeline wise, are you looking to complete within the next few months?",
    at: "2026-09-03T18:54:00Z",
    status: "read",
  },
  {
    id: "msg-sarah-4",
    leadId: "lead-sarah",
    role: "lead",
    body: "Within about four months if the numbers work. I also wanted to check mortgage eligibility before I look at units.",
    at: "2026-09-03T19:08:00Z",
  },
  {
    id: "msg-sarah-5",
    leadId: "lead-sarah",
    role: "joe",
    body: "Understood. There's a UK webinar in September covering Birmingham stock and mortgage routes — I'll send the details. Johnny Conran can also walk you through eligibility.",
    at: "2026-09-03T19:30:00Z",
    status: "read",
  },
  {
    id: "msg-sarah-6",
    leadId: "lead-sarah",
    role: "lead",
    body: "Please do. I'd like to understand Birmingham stock and mortgage eligibility ahead of the webinar.",
    at: "2026-09-03T20:01:00Z",
  },

  // Priya Patel — high intent, advisor call
  {
    id: "msg-priya-1",
    leadId: "lead-priya",
    role: "joe",
    body: "Hi Priya, Joe here from Joseph Mews. You looked at Birmingham Investment Opportunities — still focused on yield stock?",
    at: "2026-09-04T12:40:00Z",
    status: "read",
  },
  {
    id: "msg-priya-2",
    leadId: "lead-priya",
    role: "lead",
    body: "Leeds actually. Looking at around £180k, deposit is ready. Can someone call me this week?",
    at: "2026-09-04T13:02:00Z",
  },
  {
    id: "msg-priya-3",
    leadId: "lead-priya",
    role: "joe",
    body: "Yes — Johnny can take an advisor call on Leeds stock. Are you targeting completion within two months?",
    at: "2026-09-04T13:10:00Z",
    status: "read",
  },
  {
    id: "msg-priya-4",
    leadId: "lead-priya",
    role: "lead",
    body: "Yes, within 2 months. Please book me in — high priority.",
    at: "2026-09-04T14:40:00Z",
  },

  // Elena Rossi — human handoff
  {
    id: "msg-elena-1",
    leadId: "lead-elena",
    role: "joe",
    body: "Hi Elena, Joe from Joseph Mews. You signed up after How to Invest in UK Property. Manchester or London still of interest?",
    at: "2026-09-02T19:55:00Z",
    status: "read",
  },
  {
    id: "msg-elena-2",
    leadId: "lead-elena",
    role: "lead",
    body: "Both, but I need to talk through tax and remittance from Italy before I go further. Can I speak to a person?",
    at: "2026-09-02T20:22:00Z",
  },
  {
    id: "msg-elena-3",
    leadId: "lead-elena",
    role: "joe",
    body: "Of course. I'll pause automation and pass you to Johnny Conran for a human conversation.",
    at: "2026-09-02T20:40:00Z",
    status: "read",
  },
  {
    id: "msg-elena-4",
    leadId: "lead-elena",
    role: "lead",
    body: "Thank you — please have an advisor call me.",
    at: "2026-09-02T21:12:00Z",
  },
  {
    id: "msg-elena-5",
    leadId: "lead-elena",
    role: "system",
    body: "Human handoff requested. Joe will not auto-reply until a rep resumes the thread.",
    at: "2026-09-02T21:13:00Z",
  },

  // Fatima — qualified, consultation booked
  {
    id: "msg-fatima-1",
    leadId: "lead-fatima",
    role: "joe",
    body: "Hi Fatima, Joe from Joseph Mews. You registered for the UK property session — Birmingham cash purchase still the plan?",
    at: "2026-09-05T12:15:00Z",
    status: "read",
  },
  {
    id: "msg-fatima-2",
    leadId: "lead-fatima",
    role: "lead",
    body: "Yes, cash buyer, targeting Birmingham. I'd like off-plan and completed options.",
    at: "2026-09-05T12:41:00Z",
  },
  {
    id: "msg-fatima-3",
    leadId: "lead-fatima",
    role: "joe",
    body: "That's a strong fit. Johnny can run a consultation on Birmingham stock. Shall I book you in?",
    at: "2026-09-05T13:20:00Z",
    status: "read",
  },
  {
    id: "msg-fatima-4",
    leadId: "lead-fatima",
    role: "lead",
    body: "Please book it. I'm ready to move now.",
    at: "2026-09-05T14:05:00Z",
  },
  {
    id: "msg-fatima-5",
    leadId: "lead-fatima",
    role: "system",
    body: "Consultation booked with Johnny Conran.",
    at: "2026-09-05T14:06:00Z",
  },

  // Ahmed — nurture
  {
    id: "msg-ahmed-1",
    leadId: "lead-ahmed",
    role: "joe",
    body: "Hi Ahmed, Joe from Joseph Mews. Sharing a light update on Dubai off-plan cash purchases — no rush if you're still researching.",
    at: "2026-09-01T15:00:00Z",
    status: "read",
  },
  {
    id: "msg-ahmed-2",
    leadId: "lead-ahmed",
    role: "lead",
    body: "Thanks. Still exploring Dubai and Abu Dhabi over the next 6–12 months. Keep me on a light cadence.",
    at: "2026-09-01T16:20:00Z",
  },

  // Tom — opted out
  {
    id: "msg-tom-1",
    leadId: "lead-tom",
    role: "joe",
    body: "Hi Tom, Joe from Joseph Mews. You came through an investment ad — happy to share London stock if useful.",
    at: "2026-08-20T16:30:00Z",
    status: "read",
  },
  {
    id: "msg-tom-2",
    leadId: "lead-tom",
    role: "lead",
    body: "Please stop messaging me on WhatsApp.",
    at: "2026-08-20T17:00:00Z",
  },
  {
    id: "msg-tom-3",
    leadId: "lead-tom",
    role: "system",
    body: "Lead opted out. WhatsApp outreach is blocked.",
    at: "2026-08-20T17:00:30Z",
  },

  // Chris — no response after opener
  {
    id: "msg-chris-1",
    leadId: "lead-chris",
    role: "joe",
    body: "Hi Chris, Joe from Joseph Mews. You enquired about London stock around £500k — cash plus mortgage still the plan?",
    at: "2026-08-28T22:00:00Z",
    status: "delivered",
  },
];

export function getLeadById(id: string): WhatsAppLead | undefined {
  return whatsappLeads.find((l) => l.id === id);
}

export function getMessagesForLead(leadId: string): WhatsAppThreadMessage[] {
  return whatsappThreads
    .filter((m) => m.leadId === leadId)
    .sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
}

export function getWebinarById(id: string): WhatsAppWebinar | undefined {
  const base = whatsappWebinars.find((w) => w.id === id);
  if (!base) return undefined;
  return withWebinarContext(base);
}

export function withWebinarContext(w: WhatsAppWebinar): WhatsAppWebinar {
  const extras = webinarContextExtras[w.id];
  if (!extras) {
    return {
      ...w,
      url: w.url ?? "https://events.josephmews.com/" + w.id,
      templateName: w.templateName ?? "WebinarInvite_V1",
      templatePreview:
        w.templatePreview ?? messageTemplates[1]?.preview ?? "",
      relevanceApproved: w.relevanceApproved ?? w.status !== "Draft",
      leadMatchReasons:
        w.leadMatchReasons ??
        Object.fromEntries(
          w.relevantLeadIds.map((id) => [
            id,
            w.suggestedCriteria.slice(0, 2),
          ]),
        ),
    };
  }
  return { ...w, ...extras };
}

export function leadsNeedingAttention(): WhatsAppLead[] {
  return whatsappLeads.filter((l) =>
    [
      "High Intent",
      "Human Handoff",
      "Active Conversation",
      "Link Sent",
      "Awaiting Booking",
      "Verified Booked",
    ].includes(l.status),
  );
}

export function knownMissingAnswers(lead: WhatsAppLead): {
  known: { label: string; value: string }[];
  missing: string[];
} {
  const known: { label: string; value: string }[] = [];
  const missing: string[] = [];
  const push = (label: string, value: string | null | undefined, empty = false) => {
    if (empty || !value || value === "Unknown" || value === "—") missing.push(label);
    else known.push({ label, value });
  };
  push("Market", lead.market);
  push(
    "Budget",
    lead.budget != null ? String(lead.budget) : null,
    lead.budget == null,
  );
  push("Funding", lead.funding);
  push("Timeline", lead.timeline);
  push(
    "Locations",
    lead.preferredLocations.join(", ") || null,
    lead.preferredLocations.length === 0,
  );
  push("Interest", lead.interest === "Unknown" ? null : lead.interest);
  push("Readiness", lead.readiness === "Unknown" ? null : lead.readiness);
  return { known, missing };
}

export function exceptionsForLead(leadId: string): WorkerException[] {
  return workerExceptions.filter((e) => e.leadId === leadId);
}

export function upcomingWebinars(): WhatsAppWebinar[] {
  return whatsappWebinars
    .filter((w) => ["Draft", "Scheduled", "Active"].includes(w.status))
    .sort(
      (a, b) =>
        new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
    );
}

export function leadInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

/** Client-side mock parse of a lead sheet (no real XLSX parsing). */
export function mockParseLeadSheet(file: File): ImportWizardResult {
  const base = Math.max(12, Math.min(80, Math.round(file.size / 1800) || 24));
  const rowsInvalid = Math.min(5, Math.floor(base * 0.08));
  const rowsDuplicate = Math.min(12, Math.floor(base * 0.18));
  const rowsConflict = Math.min(3, Math.floor(base * 0.05));
  const rowsNew = Math.max(0, base - rowsDuplicate - rowsInvalid - rowsConflict);
  const rowsExcluded = Math.min(rowsNew, rowsInvalid + Math.floor(rowsDuplicate / 2));
  const rowsEligible = Math.max(0, rowsNew - Math.floor(rowsExcluded / 2));
  const status: UploadHistoryItem["status"] =
    rowsInvalid > 0 || rowsConflict > 0
      ? "Partial"
      : rowsNew === 0
        ? "Failed"
        : "Completed";

  const issues: ImportRowIssue[] = [];
  for (let i = 0; i < rowsInvalid; i++) {
    issues.push({
      row: 4 + i,
      name: `Invalid row ${i + 1}`,
      phone: "+44invalid",
      kind: "invalid",
      reason: i % 2 === 0 ? "Phone not E.164" : "Missing name",
    });
  }
  for (let i = 0; i < Math.min(rowsDuplicate, 3); i++) {
    issues.push({
      row: 12 + i,
      name: `Duplicate ${i + 1}`,
      phone: `+44770090${100 + i}`,
      kind: "duplicate",
      reason: "Phone already in lead pool",
    });
  }
  for (let i = 0; i < rowsConflict; i++) {
    issues.push({
      row: 20 + i,
      name: `Conflict ${i + 1}`,
      phone: `+44771100${200 + i}`,
      kind: "conflict",
      reason: "Same phone, different email vs CRM",
    });
  }

  return {
    fileName: file.name,
    columnsDetected: Object.keys(defaultImportMapping),
    mapping: { ...defaultImportMapping },
    rowsTotal: base,
    rowsNew,
    rowsDuplicate,
    rowsInvalid,
    rowsConflict,
    rowsEligible,
    rowsExcluded,
    issues,
    templateId: "tpl-intro",
    status,
  };
}
