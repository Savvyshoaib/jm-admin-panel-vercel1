import { apiRequest, unwrapData } from "@/lib/apiClient";
import {
  asRecord,
  asRecordArray,
  type ApiEnvelope,
} from "@/services/mappers";
import type {
  AudiencePreview,
  CampaignStatus,
  InterestLevel,
  LeadStatus,
  MarketFocus,
  OutreachMode,
  OverviewMetric,
  Readiness,
  WhatsAppLead,
  WhatsAppWebinar,
} from "@/data/whatsappWorkerMock";

/** Placeholder paths — unused while WhatsApp UI is mock-only. */
const whatsappPaths = {
  leads: "/admin/qiko/whatsapp/leads",
  lead: (id: string) => `/admin/qiko/whatsapp/leads/${id}`,
  webinars: "/admin/qiko/whatsapp/webinars",
  webinar: (id: string) => `/admin/qiko/whatsapp/webinars/${id}`,
  webinarMatches: (id: string) =>
    `/admin/qiko/whatsapp/webinars/${id}/matches`,
  webinarMetrics: (id: string) =>
    `/admin/qiko/whatsapp/webinars/${id}/metrics`,
  templates: "/admin/qiko/whatsapp/templates",
  sendTemplate: (id: string) =>
    `/admin/qiko/whatsapp/webinars/${id}/send-template`,
} as const;

function str(value: unknown, fallback = ""): string {
  if (value == null) return fallback;
  return String(value);
}

function num(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function bool(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") return value;
  if (value === 1 || value === "1" || value === "true") return true;
  if (value === 0 || value === "0" || value === "false") return false;
  return fallback;
}

function listPayload(data: unknown, keys: string[]): Record<string, unknown>[] {
  if (Array.isArray(data)) return asRecordArray(data);
  const rec = asRecord(data);
  for (const key of keys) {
    if (Array.isArray(rec[key])) return asRecordArray(rec[key]);
  }
  if (rec.data != null) return listPayload(rec.data, keys);
  return [];
}

function normalizeLeadStatus(raw: string): LeadStatus {
  const s = raw.trim().toLowerCase();
  const map: Record<string, LeadStatus> = {
    new: "New",
    "not contacted": "Not Contacted",
    not_contacted: "Not Contacted",
    contacted: "Contacted",
    "active conversation": "Active Conversation",
    active: "Active Conversation",
    active_conversation: "Active Conversation",
    qualified: "Qualified",
    nurture: "Nurture",
    "high intent": "High Intent",
    high_intent: "High Intent",
    "human handoff": "Human Handoff",
    handoff: "Human Handoff",
    human_handoff: "Human Handoff",
    "no response": "No Response",
    no_response: "No Response",
    closed: "Closed",
    "opted out": "Opted Out",
    opted_out: "Opted Out",
  };
  return map[s] ?? (raw as LeadStatus) ?? "New";
}

function normalizeMarket(raw: string): MarketFocus {
  const s = raw.trim().toLowerCase();
  if (s === "uk") return "UK";
  if (s === "uae") return "UAE";
  if (s.includes("uk") && s.includes("uae")) return "UK + UAE";
  if (s === "undecided" || !s) return "Undecided";
  return raw as MarketFocus;
}

function normalizeInterest(raw: string): InterestLevel {
  const s = raw.trim().toLowerCase();
  if (s === "high") return "High";
  if (s === "medium") return "Medium";
  if (s === "low") return "Low";
  return "Unknown";
}

function normalizeReadiness(raw: string): Readiness {
  const s = raw.trim().toLowerCase();
  if (s.includes("ready")) return "Ready Now";
  if (s.includes("near")) return "Near Term";
  if (s.includes("explor")) return "Exploring";
  return "Unknown";
}

function normalizeCampaignStatus(raw: string): CampaignStatus {
  const s = raw.trim().toLowerCase();
  if (s === "draft") return "Draft";
  if (s === "scheduled") return "Scheduled";
  if (s === "active") return "Active";
  if (s === "completed" || s === "complete") return "Completed";
  if (s === "cancelled" || s === "canceled") return "Cancelled";
  return (raw as CampaignStatus) || "Draft";
}

function normalizeOutreach(raw: string): OutreachMode {
  return raw.trim().toLowerCase() === "automatic" ? "Automatic" : "Manual";
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((v) => str(v)).filter(Boolean);
}

export function mapWhatsAppLead(raw: Record<string, unknown>): WhatsAppLead {
  const consent =
    typeof raw.consent === "object" && raw.consent !== null
      ? asRecord(raw.consent)
      : null;
  const budgetRaw = raw.budget ?? raw.budgetGbp ?? raw.budget_gbp;
  const budgetNum =
    budgetRaw == null || budgetRaw === "" ? null : num(budgetRaw, NaN);

  return {
    id: str(raw.id ?? raw.leadId ?? raw.lead_id ?? raw.externalId),
    name: str(raw.name ?? raw.fullName ?? raw.full_name, "Unknown lead"),
    email: str(raw.email),
    phone: str(raw.phone ?? raw.phoneNumber ?? raw.phone_number),
    market: normalizeMarket(str(raw.market ?? raw.marketFocus ?? raw.market_focus)),
    budget: budgetNum != null && Number.isFinite(budgetNum) ? budgetNum : null,
    interest: normalizeInterest(
      str(raw.interest ?? raw.interestLevel ?? raw.interest_level, "Unknown"),
    ),
    readiness: normalizeReadiness(
      str(raw.readiness ?? raw.buyerReadiness ?? raw.buyer_readiness, "Unknown"),
    ),
    status: normalizeLeadStatus(str(raw.status ?? raw.stage, "New")),
    source: str(raw.source ?? raw.campaign ?? raw.campaignName),
    assignedRep: str(
      raw.assignedRep ?? raw.assigned_rep ?? raw.repName ?? raw.rep,
      "Unassigned",
    ),
    conversationSummary: str(
      raw.conversationSummary ??
        raw.conversation_summary ??
        raw.summary ??
        raw.lastMessage ??
        raw.last_message,
    ),
    profileNotes: str(
      raw.profileNotes ?? raw.profile_notes ?? raw.notes ?? raw.bio,
    ),
    stage: str(raw.stage ?? raw.pipelineStage ?? raw.pipeline_stage, "Lead"),
    qualificationPct: Math.max(
      0,
      Math.min(
        100,
        num(
          raw.qualificationPct ??
            raw.qualification_pct ??
            raw.qualificationScore ??
            raw.score,
          0,
        ),
      ),
    ),
    outreachNote: str(
      raw.outreachNote ?? raw.outreach_note ?? raw.nextAction ?? raw.next_action,
    ),
    lastContactedAt:
      raw.lastContactedAt == null && raw.last_contacted_at == null
        ? null
        : str(raw.lastContactedAt ?? raw.last_contacted_at),
    lastResponseAt:
      raw.lastResponseAt == null && raw.last_response_at == null
        ? null
        : str(raw.lastResponseAt ?? raw.last_response_at),
    handoffRequested: bool(
      raw.handoffRequested ?? raw.handoff_requested ?? raw.handoff,
      false,
    ),
    whatsappConsent: bool(
      raw.whatsappConsent ??
        raw.whatsapp_consent ??
        consent?.granted ??
        consent?.whatsapp,
      true,
    ),
    optedOut: bool(raw.optedOut ?? raw.opted_out, false),
    funding: str(raw.funding ?? raw.fundingType ?? raw.funding_type),
    timeline: str(raw.timeline ?? raw.investmentTimeline),
    preferredLocations: stringList(
      raw.preferredLocations ?? raw.preferred_locations ?? raw.locations,
    ),
    completeness: "partial",
    inbound: false,
    hasConflict: false,
    conflictReason: null,
    ownerStatus: "assigned",
    ownerName: str(
      raw.assignedRep ?? raw.assigned_rep ?? raw.repName ?? raw.rep,
      "Unassigned",
    ),
    bookingState: "none",
    bookingEvidence: null,
    handoffState: bool(
      raw.handoffRequested ?? raw.handoff_requested ?? raw.handoff,
      false,
    )
      ? "pending"
      : "none",
    canResumeAutomation: false,
  };
}

function emptyAudience(): AudiencePreview {
  return {
    total: 0,
    matching: 0,
    whatsappEligible: 0,
    excludedNoConsent: 0,
    optedOut: 0,
    finalAudience: 0,
  };
}

export function mapWhatsAppWebinar(
  raw: Record<string, unknown>,
): WhatsAppWebinar {
  const engagement = asRecord(raw.engagement ?? raw.metrics ?? {});
  const audienceRaw = asRecord(raw.audience ?? raw.audiencePreview ?? {});
  const criteria = asRecord(raw.criteria ?? {});
  const relevant =
    stringList(raw.relevantLeadIds ?? raw.relevant_lead_ids) ||
    stringList(raw.matchedLeadIds);

  return {
    id: str(raw.id ?? raw.webinarId ?? raw.webinar_id ?? raw.externalId),
    title: str(raw.title ?? raw.name, "Untitled webinar"),
    market: str(raw.market, "UK"),
    scheduledAt: str(
      raw.scheduledAt ?? raw.scheduled_at ?? raw.startsAt ?? raw.starts_at,
    ),
    timezone: str(raw.timezone ?? raw.tz, "Europe/London"),
    status: normalizeCampaignStatus(str(raw.status, "Draft")),
    outreachMode: normalizeOutreach(
      str(raw.outreachMode ?? raw.outreach_mode, "Manual"),
    ),
    relevantLeadIds: relevant,
    engagement: {
      invited: num(engagement.invited ?? engagement.sent),
      opened: num(engagement.opened ?? engagement.opens),
      replied: num(engagement.replied ?? engagement.replies),
      registered: num(engagement.registered ?? engagement.registrations),
      attended: num(engagement.attended ?? engagement.attendance),
    },
    audience: {
      total: num(audienceRaw.total, emptyAudience().total),
      matching: num(audienceRaw.matching, emptyAudience().matching),
      whatsappEligible: num(
        audienceRaw.whatsappEligible ?? audienceRaw.whatsapp_eligible,
      ),
      excludedNoConsent: num(
        audienceRaw.excludedNoConsent ?? audienceRaw.excluded_no_consent,
      ),
      optedOut: num(audienceRaw.optedOut ?? audienceRaw.opted_out),
      finalAudience: num(
        audienceRaw.finalAudience ?? audienceRaw.final_audience,
      ),
    },
    suggestedCriteria: stringList(
      raw.suggestedCriteria ??
        raw.suggested_criteria ??
        criteria.locations ??
        criteria.readiness,
    ),
    description: str(raw.description ?? raw.summary),
  };
}

export async function fetchWhatsAppLeads(query?: {
  limit?: number;
  offset?: number;
  q?: string;
  status?: string;
}): Promise<{ items: WhatsAppLead[]; total: number; message: string }> {
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    whatsappPaths.leads,
    {
      query: {
        limit: query?.limit ?? 100,
        offset: query?.offset ?? 0,
        q: query?.q,
        status: query?.status,
      },
    },
  );
  const data = unwrapData(raw);
  const rows = listPayload(data, ["leads", "items", "results", "data"]);
  const items = rows.map(mapWhatsAppLead).filter((l) => l.id);
  const rec = asRecord(data);
  return {
    items,
    total: num(rec.total ?? rec.count, items.length),
    message: raw.message || "Success.",
  };
}

export async function fetchWhatsAppLead(
  leadId: string,
): Promise<{ lead: WhatsAppLead | null; message: string }> {
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    whatsappPaths.lead(leadId),
  );
  const data = unwrapData(raw);
  if (!data) return { lead: null, message: raw.message || "Success." };
  const rec = asRecord(data);
  const nested =
    typeof rec.lead === "object" && rec.lead !== null
      ? asRecord(rec.lead)
      : rec;
  const lead = mapWhatsAppLead(nested);
  return {
    lead: lead.id ? lead : null,
    message: raw.message || "Success.",
  };
}

export async function createWhatsAppLead(
  input: Record<string, unknown>,
): Promise<{ lead: WhatsAppLead; message: string }> {
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    whatsappPaths.leads,
    { method: "POST", body: input },
  );
  const data = unwrapData(raw);
  const rec = asRecord(data);
  const nested =
    typeof rec.lead === "object" && rec.lead !== null
      ? asRecord(rec.lead)
      : rec;
  return {
    lead: mapWhatsAppLead(nested),
    message: raw.message || "Lead created.",
  };
}

export async function fetchWhatsAppWebinars(query?: {
  limit?: number;
  offset?: number;
}): Promise<{ items: WhatsAppWebinar[]; total: number; message: string }> {
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    whatsappPaths.webinars,
    {
      query: {
        limit: query?.limit ?? 100,
        offset: query?.offset ?? 0,
      },
    },
  );
  const data = unwrapData(raw);
  const rows = listPayload(data, ["webinars", "items", "results", "data"]);
  const items = rows.map(mapWhatsAppWebinar).filter((w) => w.id);
  const rec = asRecord(data);
  return {
    items,
    total: num(rec.total ?? rec.count, items.length),
    message: raw.message || "Success.",
  };
}

export async function fetchWhatsAppWebinar(
  webinarId: string,
): Promise<{ webinar: WhatsAppWebinar | null; message: string }> {
  // Prefer direct GET when available; fall back to list lookup (Postman has list + nested routes).
  try {
    const raw = await apiRequest<ApiEnvelope<unknown>>(
      whatsappPaths.webinar(webinarId),
    );
    const data = unwrapData(raw);
    if (data) {
      const rec = asRecord(data);
      const nested =
        typeof rec.webinar === "object" && rec.webinar !== null
          ? asRecord(rec.webinar)
          : rec;
      const webinar = mapWhatsAppWebinar(nested);
      if (webinar.id) {
        return { webinar, message: raw.message || "Success." };
      }
    }
  } catch {
    /* fall through to list */
  }

  const { items, message } = await fetchWhatsAppWebinars({
    limit: 100,
    offset: 0,
  });
  const webinar = items.find((w) => String(w.id) === String(webinarId)) ?? null;
  return { webinar, message };
}

export async function createWhatsAppWebinar(
  input: Record<string, unknown>,
): Promise<{ webinar: WhatsAppWebinar; message: string }> {
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    whatsappPaths.webinars,
    { method: "POST", body: input },
  );
  const data = unwrapData(raw);
  const rec = asRecord(data);
  const nested =
    typeof rec.webinar === "object" && rec.webinar !== null
      ? asRecord(rec.webinar)
      : rec;
  return {
    webinar: mapWhatsAppWebinar(nested),
    message: raw.message || "Webinar created.",
  };
}

export async function fetchWhatsAppWebinarMatches(
  webinarId: string,
  query?: { eligible?: boolean; limit?: number; offset?: number },
): Promise<{ items: WhatsAppLead[]; total: number }> {
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    whatsappPaths.webinarMatches(webinarId),
    {
      query: {
        eligible: query?.eligible ?? true,
        limit: query?.limit ?? 50,
        offset: query?.offset ?? 0,
      },
    },
  );
  const data = unwrapData(raw);
  const rows = listPayload(data, ["matches", "leads", "items", "results"]);
  const items = rows.map(mapWhatsAppLead).filter((l) => l.id);
  const rec = asRecord(data);
  return { items, total: num(rec.total, items.length) };
}

export async function fetchWhatsAppWebinarMetrics(
  webinarId: string,
): Promise<Record<string, unknown>> {
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    whatsappPaths.webinarMetrics(webinarId),
  );
  return asRecord(unwrapData(raw));
}

export async function fetchWhatsAppTemplates(query?: {
  active?: boolean;
}): Promise<{ items: Record<string, unknown>[] }> {
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    whatsappPaths.templates,
    { query: { active: query?.active ?? true } },
  );
  const data = unwrapData(raw);
  return {
    items: listPayload(data, ["templates", "items", "results", "data"]),
  };
}

export async function sendWhatsAppWebinarTemplate(
  webinarId: string,
  body: Record<string, unknown>,
  idempotencyKey: string,
): Promise<{ message: string }> {
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    whatsappPaths.sendTemplate(webinarId),
    {
      method: "POST",
      body,
      headers: { "Idempotency-Key": idempotencyKey },
    },
  );
  return { message: raw.message || "Template send queued." };
}

export function leadInitialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
}

export function computeOverviewMetrics(
  leads: WhatsAppLead[],
  webinars: WhatsAppWebinar[],
): OverviewMetric[] {
  const total = leads.length;
  const isNew = (l: WhatsAppLead) =>
    l.status === "New" || l.status === "Not Contacted";
  const contacted = leads.filter(
    (l) =>
      l.status !== "New" &&
      l.status !== "Not Contacted" &&
      l.status !== "Opted Out",
  );
  const active = leads.filter((l) => l.status === "Active Conversation");
  const highIntent = leads.filter((l) => l.status === "High Intent");
  const handoffs = leads.filter(
    (l) => l.status === "Human Handoff" || l.handoffRequested,
  );
  const bookings = leads.filter(
    (l) =>
      l.status === "Qualified" ||
      /book|consult/i.test(l.outreachNote) ||
      /book|consult/i.test(l.conversationSummary),
  );
  const responded = contacted.filter((l) => Boolean(l.lastResponseAt));
  const responseRate =
    contacted.length > 0
      ? Math.round((responded.length / contacted.length) * 100)
      : 0;
  const noResponseRate = contacted.length > 0 ? 100 - responseRate : 0;
  const upcomingWebinars = webinars.filter((w) => {
    const t = Date.parse(w.scheduledAt);
    return Number.isFinite(t) ? t >= Date.now() - 60_000 : w.status !== "Completed";
  });

  return [
    { key: "total", label: "Total leads", value: String(total), hint: "In lead pool" },
    {
      key: "new",
      label: "New leads",
      value: String(leads.filter(isNew).length),
      hint: "Awaiting outreach",
      tone: "up",
    },
    {
      key: "contacted",
      label: "Contacted",
      value: String(contacted.length),
      hint: "Business-initiated",
    },
    {
      key: "active",
      label: "Active conversations",
      value: String(active.length),
      hint: "Live with Joe",
    },
    {
      key: "response",
      label: "Response rate",
      value: `${responseRate}%`,
      hint: "Of contacted",
      tone: responseRate >= 50 ? "up" : "down",
    },
    {
      key: "no_response",
      label: "No response",
      value: `${noResponseRate}%`,
      hint: "Of contacted",
      tone: "down",
    },
    {
      key: "high_intent",
      label: "High intent",
      value: String(highIntent.length),
      hint: "Ready for rep",
      tone: "up",
    },
    {
      key: "handoffs",
      label: "Human handoffs",
      value: String(handoffs.length),
      hint: "Automation paused",
      tone: "down",
    },
    {
      key: "bookings",
      label: "Bookings",
      value: String(bookings.length),
      hint: "Consultations",
      tone: "up",
    },
    {
      key: "webinars",
      label: "Upcoming webinars",
      value: String(upcomingWebinars.length),
      hint: "Relevance matched",
    },
  ];
}

export function computePipelineByStatus(
  leads: WhatsAppLead[],
): { status: LeadStatus; count: number }[] {
  const order: LeadStatus[] = [
    "Active Conversation",
    "High Intent",
    "Qualified",
    "Human Handoff",
    "Nurture",
    "No Response",
    "Not Contacted",
    "Opted Out",
  ];
  const counts = new Map<LeadStatus, number>();
  for (const lead of leads) {
    counts.set(lead.status, (counts.get(lead.status) ?? 0) + 1);
  }
  return order
    .map((status) => ({ status, count: counts.get(status) ?? 0 }))
    .filter((row) => row.count > 0);
}

export function computeMarketInterest(
  leads: WhatsAppLead[],
): { market: string; pct: number; count: number }[] {
  if (leads.length === 0) return [];
  const counts = new Map<string, number>();
  for (const lead of leads) {
    const key = lead.market || "Undecided";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([market, count]) => ({
      market,
      count,
      pct: Math.round((count / leads.length) * 100),
    }))
    .sort((a, b) => b.count - a.count);
}

export function leadsNeedingAttentionFrom(
  leads: WhatsAppLead[],
): WhatsAppLead[] {
  const rank = (l: WhatsAppLead) => {
    if (l.status === "Human Handoff" || l.handoffRequested) return 0;
    if (l.status === "High Intent") return 1;
    if (l.status === "Active Conversation") return 2;
    if (l.status === "Qualified") return 3;
    return 9;
  };
  return [...leads]
    .filter((l) => rank(l) < 9)
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, 8);
}

export function pickBestNextLead(leads: WhatsAppLead[]): WhatsAppLead | null {
  return (
    leads.find((l) => l.status === "High Intent") ||
    leads.find((l) => l.handoffRequested || l.status === "Human Handoff") ||
    leads.find((l) => l.status === "Active Conversation") ||
    leads[0] ||
    null
  );
}
