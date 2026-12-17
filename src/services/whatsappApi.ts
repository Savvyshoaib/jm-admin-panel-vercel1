import {
  ApiError,
  apiFormRequest,
  apiRequest,
  unwrapData,
} from "@/lib/apiClient";
import { endpoints } from "@/services/endpoints";
import {
  asRecord,
  asRecordArray,
  type ApiEnvelope,
} from "@/services/mappers";
import { USE_MOCK_DATA } from "@/services/mockFlags";
import * as mock from "@/services/mockWhatsApp";
import type {
  AudiencePreview,
  BookingState,
  CampaignStatus,
  HandoffState,
  InterestLevel,
  KnowledgeDocument,
  KnowledgeDocStatus,
  LeadStatus,
  MarketFocus,
  OutreachMode,
  OverviewMetric,
  OwnerStatus,
  Readiness,
  WhatsAppLead,
  WhatsAppMsgRole,
  WhatsAppMsgStatus,
  WhatsAppThreadMessage,
  WhatsAppWebinar,
} from "@/data/whatsappWorkerMock";

const paths = endpoints.qiko.whatsapp;
const knowledgePaths = endpoints.qiko.knowledge;

export type AdminConnectionHealth = {
  online: boolean;
  pingOk: boolean;
  healthOk: boolean;
  pingMs: number | null;
  healthMs: number | null;
  pingDetail: string;
  healthDetail: string;
};

export type WhatsAppChannelStatus = {
  connected: boolean;
  provider: string;
  detail: string;
  raw: Record<string, unknown>;
};

export type WhatsAppOverviewSnapshot = {
  /** null = field not present in API payload (keep leads-derived KPI). */
  totalLeads: number | null;
  newLeads: number | null;
  contacted: number | null;
  activeConversations: number | null;
  highIntent: number | null;
  handoffs: number | null;
  bookings: number | null;
  upcomingWebinars: number | null;
  responseRate: number | null;
  attentionCount: number | null;
  raw: Record<string, unknown>;
};

async function probeEndpoint(
  path: string,
  auth: boolean,
): Promise<{ ok: boolean; ms: number; detail: string }> {
  const started = performance.now();
  try {
    const raw = await apiRequest<unknown>(path, { auth });
    const ms = Math.round(performance.now() - started);
    const rec =
      raw && typeof raw === "object" ? asRecord(raw) : ({ value: raw } as Record<string, unknown>);
    const detail =
      str(rec.message ?? rec.status ?? rec.state ?? rec.ok) ||
      (typeof raw === "string" ? raw.slice(0, 80) : "OK");
    return { ok: true, ms, detail };
  } catch (err) {
    const ms = Math.round(performance.now() - started);
    const detail =
      err instanceof Error ? err.message : "Request failed";
    return { ok: false, ms, detail };
  }
}

/** Uses Meta collection routes: GET /admin/ping + GET /up. */
export async function fetchAdminConnectionHealth(): Promise<AdminConnectionHealth> {
  if (USE_MOCK_DATA) return mock.mockConnectionHealth();
  const [ping, health] = await Promise.all([
    probeEndpoint(endpoints.meta.ping, true),
    probeEndpoint(endpoints.meta.health, false),
  ]);
  return {
    online: ping.ok || health.ok,
    pingOk: ping.ok,
    healthOk: health.ok,
    pingMs: ping.ms,
    healthMs: health.ms,
    pingDetail: ping.detail,
    healthDetail: health.detail,
  };
}

function firstObject(
  rec: Record<string, unknown>,
  keys: string[],
): Record<string, unknown> | null {
  for (const key of keys) {
    const value = rec[key];
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return asRecord(value);
    }
  }
  return null;
}

function isConnectedState(state: string): boolean {
  const s = state.toLowerCase().trim();
  if (!s) return false;
  if (
    s.includes("disconnect") ||
    s.includes("offline") ||
    s.includes("fail") ||
    s.includes("error") ||
    s.includes("down") ||
    s === "no"
  ) {
    return false;
  }
  return (
    s.includes("connect") ||
    s.includes("online") ||
    s.includes("healthy") ||
    s.includes("ready") ||
    s.includes("operational") ||
    s.includes("available") ||
    s.includes("active") ||
    s.includes("enabled") ||
    s.includes("running") ||
    s === "up" ||
    s === "ok" ||
    s === "true" ||
    s === "1"
  );
}

export async function fetchWhatsAppChannelStatus(): Promise<WhatsAppChannelStatus> {
  if (USE_MOCK_DATA) return mock.mockChannelStatus();
  const raw = await apiRequest<ApiEnvelope<unknown>>(paths.status);
  const envelope = asRecord(raw);
  // Preprod returns a flat payload (no { data } envelope):
  // { configured, inboundEnabled, autoReplyEnabled, lastInboundAt, ... }
  const data = asRecord(
    envelope.data !== undefined ? unwrapData(raw) : raw,
  );
  const nested =
    firstObject(data, [
      "status",
      "channel",
      "connection",
      "health",
      "interakt",
      "whatsapp",
      "provider",
      "result",
      "payload",
    ]) ?? data;

  const providerCandidate =
    nested.providerName ??
    nested.provider_name ??
    (typeof nested.provider === "string" ? nested.provider : null) ??
    (typeof nested.channel === "string" ? nested.channel : null) ??
    nested.vendor ??
    nested.source ??
    data.provider ??
    "Interakt";
  const provider = str(providerCandidate, "Interakt") || "Interakt";

  const state = str(
    nested.state ??
      (typeof nested.status === "string" ? nested.status : null) ??
      nested.connectionStatus ??
      nested.connection_status ??
      nested.health ??
      nested.healthStatus ??
      nested.health_status ??
      (typeof data.status === "string" ? data.status : null),
  );

  const explicit =
    nested.connected ??
    nested.isConnected ??
    nested.is_connected ??
    nested.online ??
    nested.ok ??
    nested.healthy ??
    nested.ready ??
    nested.available ??
    nested.enabled ??
    data.connected ??
    data.ok;

  const configured = bool(
    nested.configured ?? data.configured,
    false,
  );
  const inboundEnabled = bool(
    nested.inboundEnabled ??
      nested.inbound_enabled ??
      data.inboundEnabled ??
      data.inbound_enabled,
    false,
  );
  const autoReplyEnabled = bool(
    nested.autoReplyEnabled ??
      nested.auto_reply_enabled ??
      data.autoReplyEnabled ??
      data.auto_reply_enabled,
    false,
  );
  const hasActivity = Boolean(
    nested.lastInboundAt ??
      nested.last_inbound_at ??
      nested.lastSentAt ??
      nested.last_sent_at ??
      data.lastInboundAt ??
      data.lastSentAt,
  );

  const hasExplicit = explicit !== undefined && explicit !== null && explicit !== "";
  const connected = hasExplicit
    ? bool(explicit, false)
    : state
      ? isConnectedState(state)
      : configured && (inboundEnabled || autoReplyEnabled || hasActivity);

  const lastInbound = str(
    nested.lastInboundAt ?? nested.last_inbound_at ?? data.lastInboundAt,
  );
  const lastSent = str(
    nested.lastSentAt ?? nested.last_sent_at ?? data.lastSentAt,
  );
  const detailParts = [
    str(
      nested.message ??
        nested.detail ??
        nested.reason ??
        nested.lastError ??
        nested.last_error ??
        data.message ??
        envelope.message,
    ),
    configured ? "configured" : "not configured",
    inboundEnabled ? "inbound on" : "inbound off",
    autoReplyEnabled ? "auto-reply on" : "auto-reply off",
    lastInbound ? `last inbound ${lastInbound}` : "",
    lastSent ? `last sent ${lastSent}` : "",
  ].filter(Boolean);
  const detail =
    detailParts.join(" · ") ||
    (connected
      ? `${provider} channel connected`
      : `${provider} channel offline`);
  return {
    connected,
    provider,
    detail,
    raw: { ...data, ...nested },
  };
}

/** Returns null when none of the keys exist — so UI can keep leads-derived KPIs. */
function overviewNumber(
  rec: Record<string, unknown>,
  keys: string[],
): number | null {
  for (const key of keys) {
    const value = rec[key];
    if (value == null || value === "") continue;
    // Skip arrays/objects (e.g. leads: [...]) — only scalar counts.
    if (typeof value === "object") continue;
    const n = num(value, NaN);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function flattenOverviewRecord(
  rec: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...rec };
  for (const key of [
    "byStatus",
    "by_status",
    "statusCounts",
    "status_counts",
    "counts",
    "stats",
    "kpis",
    "metrics",
    "summary",
  ]) {
    const nested = firstObject(rec, [key]);
    if (nested) Object.assign(out, nested);
  }
  return out;
}

export async function fetchWhatsAppOverview(): Promise<WhatsAppOverviewSnapshot> {
  if (USE_MOCK_DATA) return mock.mockOverview();
  const raw = await apiRequest<ApiEnvelope<unknown>>(paths.overview);
  const envelope = asRecord(raw);
  // Preprod returns a flat payload:
  // { leads: { total, byStatus, inHandoff, booked }, sends7d: {...} }
  const data = asRecord(
    envelope.data !== undefined ? unwrapData(raw) : raw,
  );
  const base =
    firstObject(data, ["overview", "metrics", "stats", "summary", "kpis"]) ??
    data;
  const nested = flattenOverviewRecord(base);
  const leadsBlock =
    firstObject(nested, ["leads", "leadStats", "lead_stats"]) ?? null;
  const byStatus =
    firstObject(leadsBlock ?? {}, ["byStatus", "by_status"]) ??
    firstObject(nested, ["byStatus", "by_status"]) ??
    {};
  const sends7d =
    firstObject(nested, ["sends7d", "sends_7d", "sends"]) ?? {};

  const responseRateRaw = overviewNumber(nested, [
    "responseRate",
    "response_rate",
    "responsePct",
    "response_pct",
  ]);

  const notContacted =
    overviewNumber(byStatus, ["Not Contacted", "not_contacted", "New", "new"]) ??
    overviewNumber(nested, ["newLeads", "new_leads", "new"]);
  const active =
    overviewNumber(byStatus, [
      "Active Conversation",
      "active_conversation",
      "active",
    ]) ??
    overviewNumber(nested, [
      "activeConversations",
      "active_conversations",
      "active",
    ]);
  const handoffs =
    overviewNumber(byStatus, ["Human Handoff", "human_handoff"]) ??
    overviewNumber(leadsBlock ?? {}, ["inHandoff", "in_handoff"]) ??
    overviewNumber(nested, ["handoffs", "humanHandoffs", "human_handoffs"]);
  const highIntent =
    overviewNumber(byStatus, ["High Intent", "high_intent", "Link Sent"]) ??
    overviewNumber(nested, ["highIntent", "high_intent", "highIntentLeads"]);
  const bookings =
    overviewNumber(leadsBlock ?? {}, ["booked", "verifiedBooked"]) ??
    overviewNumber(byStatus, [
      "Verified Booked",
      "Qualified",
      "verified_booked",
    ]) ??
    overviewNumber(nested, ["bookings", "verifiedBooked", "verified_booked"]);

  const totalFromStatuses = Object.values(byStatus).reduce<number>(
    (sum, value) => sum + (typeof value === "number" ? value : num(value, 0)),
    0,
  );
  const contactedFromStatuses =
    totalFromStatuses > 0 && notContacted != null
      ? Math.max(0, totalFromStatuses - notContacted)
      : null;

  return {
    totalLeads:
      overviewNumber(leadsBlock ?? {}, ["total", "count"]) ??
      overviewNumber(nested, [
        "totalLeads",
        "total_leads",
        "leadsCount",
        "leads_count",
        "total",
      ]) ??
      (totalFromStatuses > 0 ? totalFromStatuses : null),
    newLeads: notContacted,
    contacted:
      overviewNumber(nested, [
        "contacted",
        "contactedLeads",
        "contacted_leads",
      ]) ?? contactedFromStatuses,
    activeConversations: active,
    highIntent,
    handoffs,
    bookings,
    upcomingWebinars: overviewNumber(nested, [
      "upcomingWebinars",
      "upcoming_webinars",
      "webinarCount",
      "webinar_count",
    ]),
    responseRate:
      responseRateRaw == null
        ? null
        : responseRateRaw <= 1
          ? Math.round(responseRateRaw * 100)
          : Math.round(responseRateRaw),
    attentionCount:
      overviewNumber(nested, [
        "attentionCount",
        "attention",
        "needsAttention",
        "needs_attention",
      ]) ??
      (active != null || handoffs != null || highIntent != null
        ? (active ?? 0) + (handoffs ?? 0) + (highIntent ?? 0)
        : null),
    raw: {
      ...nested,
      ...(leadsBlock ? { leads: leadsBlock } : {}),
      ...(Object.keys(byStatus).length ? { byStatus } : {}),
      ...(Object.keys(sends7d).length ? { sends7d } : {}),
    },
  };
}

export async function previewWhatsAppWebinarAudience(input: {
  criteria: Record<string, unknown>;
  market?: string;
}): Promise<{
  audience: AudiencePreview;
  items: WhatsAppLead[];
  message: string;
}> {
  if (USE_MOCK_DATA) return mock.mockPreviewAudience(input);
  // Preprod validates top-level `market` and rejects criteria.market.
  const market = str(
    input.market ??
      input.criteria.market ??
      (Array.isArray(input.criteria.locations)
        ? (input.criteria.locations as unknown[]).join(" + ")
        : ""),
    "UK",
  );
  const { market: _ignored, ...criteriaRest } = input.criteria;
  const raw = await apiRequest<ApiEnvelope<unknown>>(paths.webinarMatchesPreview, {
    method: "POST",
    body: {
      market: market || "UK",
      ...(Object.keys(criteriaRest).length ? { criteria: criteriaRest } : {}),
    },
  });
  const data = unwrapData(raw);
  const rec = asRecord(data);
  const audienceRaw = asRecord(
    rec.audience ?? rec.audiencePreview ?? rec.preview ?? rec,
  );
  const rows = listPayload(data, [
    "matches",
    "leads",
    "items",
    "results",
    "preview",
  ]);
  const items = rows.map(mapWhatsAppLead).filter((lead) => lead.id);
  return {
    audience: {
      total: num(audienceRaw.total, items.length),
      matching: num(audienceRaw.matching ?? audienceRaw.matched, items.length),
      whatsappEligible: num(
        audienceRaw.whatsappEligible ?? audienceRaw.whatsapp_eligible,
        items.filter((lead) => lead.whatsappConsent).length,
      ),
      excludedNoConsent: num(
        audienceRaw.excludedNoConsent ?? audienceRaw.excluded_no_consent,
        items.filter((lead) => !lead.whatsappConsent && !lead.optedOut).length,
      ),
      optedOut: num(
        audienceRaw.optedOut ?? audienceRaw.opted_out,
        items.filter((lead) => lead.optedOut).length,
      ),
      finalAudience: num(
        audienceRaw.finalAudience ?? audienceRaw.final_audience,
        items.filter((lead) => lead.whatsappConsent && !lead.optedOut).length,
      ),
    },
    items,
    message: raw.message || "Audience preview ready.",
  };
}

export async function sendWhatsAppLeadMessage(
  leadId: string,
  input: { text: string; sentBy: string },
  idempotencyKey: string,
): Promise<{ message: string; item: WhatsAppThreadMessage | null }> {
  if (USE_MOCK_DATA) return mock.mockSendMessage(leadId, input);
  const raw = await apiRequest<ApiEnvelope<unknown>>(paths.leadMessages(leadId), {
    method: "POST",
    body: {
      text: input.text,
      sentBy: input.sentBy,
    },
    headers: { "Idempotency-Key": idempotencyKey },
  });
  const status = apiMessage(raw, "Message sent.");
  const data = unwrapData(raw);
  const nested =
    messageRecord(data) ??
    messageRecord(raw) ??
    (data != null && typeof data === "object" && !Array.isArray(data)
      ? asRecord(data)
      : null);

  if (!nested) {
    return { message: status, item: null };
  }

  const mapped = mapWhatsAppMessage(
    {
      ...nested,
      body: nested.body ?? nested.text ?? nested.content ?? input.text,
      role: nested.role ?? nested.sender ?? "joe",
      at:
        nested.at ??
        nested.createdAt ??
        nested.created_at ??
        nested.sentAt ??
        nested.sent_at ??
        new Date().toISOString(),
    },
    leadId,
  );
  return {
    message: status,
    item: mapped.body ? mapped : null,
  };
}

function str(value: unknown, fallback = ""): string {
  if (value == null) return fallback;
  return String(value);
}

/** Toast/UI-safe status text — never return a nested API object as `message`. */
function apiMessage(raw: unknown, fallback: string): string {
  const rec = asRecord(raw);
  if (typeof rec.message === "string" && rec.message.trim()) {
    return rec.message.trim();
  }
  if (typeof rec.detail === "string" && rec.detail.trim()) {
    return rec.detail.trim();
  }
  return fallback;
}

function messageRecord(raw: unknown): Record<string, unknown> | null {
  if (raw == null || typeof raw !== "object") return null;
  const rec = asRecord(raw);
  for (const key of ["message", "item", "result", "payload"]) {
    const value = rec[key];
    if (value != null && typeof value === "object" && !Array.isArray(value)) {
      return asRecord(value);
    }
  }
  return null;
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
  // Nested envelopes: { data: { items: [] } }, { result: { leads: [] } }
  for (const nestKey of ["data", "result", "payload", "response"]) {
    if (rec[nestKey] != null && typeof rec[nestKey] === "object") {
      const nested = listPayload(rec[nestKey], keys);
      if (nested.length) return nested;
    }
  }
  return [];
}

function normalizeLeadStatus(raw: string): LeadStatus {
  const s = raw.trim().toLowerCase().replace(/_/g, " ");
  const map: Record<string, LeadStatus> = {
    new: "New",
    "not contacted": "Not Contacted",
    contacted: "Contacted",
    "link sent": "Link Sent",
    "awaiting booking": "Awaiting Booking",
    "verified booked": "Verified Booked",
    "active conversation": "Active Conversation",
    active: "Active Conversation",
    qualified: "Qualified",
    nurture: "Nurture",
    "high intent": "High Intent",
    "human handoff": "Human Handoff",
    handoff: "Human Handoff",
    "no response": "No Response",
    closed: "Closed",
    "opted out": "Opted Out",
  };
  return map[s] ?? (raw as LeadStatus) ?? "New";
}

function normalizeBookingState(raw: string): BookingState {
  const s = raw.trim().toLowerCase().replace(/_/g, " ");
  if (s.includes("invalid")) return "invalid_link";
  if (s.includes("verified") || s.includes("booked")) return "verified";
  if (s.includes("await")) return "awaiting";
  if (s.includes("link")) return "link_sent";
  if (s.includes("cancel")) return "cancelled";
  if (s.includes("resched")) return "rescheduled";
  return "none";
}

function normalizeHandoffState(raw: string): HandoffState {
  const s = raw.trim().toLowerCase();
  if (s.includes("fail")) return "failed";
  if (s.includes("success") || s.includes("done") || s.includes("complete"))
    return "success";
  if (s.includes("pend") || s.includes("request") || s === "true") return "pending";
  return "none";
}

function normalizeOwnerStatus(raw: string): OwnerStatus {
  const s = raw.trim().toLowerCase();
  if (s.includes("miss")) return "missing";
  if (s.includes("ambig")) return "ambiguous";
  if (s.includes("leave")) return "on_leave";
  return "assigned";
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

  const phone = str(raw.phone ?? raw.phoneNumber ?? raw.phone_number);
  const externalId = str(raw.externalId ?? raw.external_id);
  const rawId = str(
    raw.id ?? raw.leadId ?? raw.lead_id ?? raw._id ?? raw.uuid,
  );
  return {
    id: rawId || externalId || (phone ? `phone:${phone}` : ""),
    name: str(raw.name ?? raw.fullName ?? raw.full_name, "Unknown lead"),
    email: str(raw.email),
    phone,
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
        raw.last_message ??
        raw.lastInboundMessage ??
        raw.last_inbound_message ??
        raw.latestMessage ??
        raw.latest_message ??
        raw.messagePreview ??
        raw.message_preview,
    ),
    profileNotes: str(
      raw.profileNotes ??
        raw.profile_notes ??
        raw.notes ??
        raw.bio ??
        raw.investmentExperience ??
        raw.investment_experience,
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
    lastContactedAt: (() => {
      const value =
        raw.lastContactedAt ??
        raw.last_contacted_at ??
        raw.lastSentAt ??
        raw.last_sent_at ??
        raw.lastOutboundAt ??
        raw.last_outbound_at ??
        raw.updatedAt ??
        raw.updated_at;
      return value == null || value === "" ? null : str(value);
    })(),
    lastResponseAt: (() => {
      const value =
        raw.lastResponseAt ??
        raw.last_response_at ??
        raw.lastInboundAt ??
        raw.last_inbound_at ??
        raw.lastMessageAt ??
        raw.last_message_at;
      return value == null || value === "" ? null : str(value);
    })(),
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
    completeness: (() => {
      const c = str(raw.completeness).toLowerCase();
      if (c === "complete") return "complete";
      if (c === "unknown") return "unknown";
      return "partial";
    })(),
    inbound: bool(raw.inbound ?? raw.isInbound ?? raw.is_inbound, false),
    hasConflict: bool(raw.hasConflict ?? raw.has_conflict, false),
    conflictReason:
      raw.conflictReason == null && raw.conflict_reason == null
        ? null
        : str(raw.conflictReason ?? raw.conflict_reason),
    ownerStatus: normalizeOwnerStatus(
      str(raw.ownerStatus ?? raw.owner_status, "assigned"),
    ),
    ownerName:
      str(raw.ownerName ?? raw.owner_name) ||
      str(raw.assignedRep ?? raw.assigned_rep ?? raw.repName ?? raw.rep) ||
      null,
    bookingState: normalizeBookingState(
      str(raw.bookingState ?? raw.booking_state ?? raw.bookingStatus, ""),
    ),
    bookingEvidence:
      raw.bookingEvidence == null && raw.booking_evidence == null
        ? null
        : str(raw.bookingEvidence ?? raw.booking_evidence),
    handoffState: (() => {
      const explicit = str(raw.handoffState ?? raw.handoff_state);
      if (explicit) return normalizeHandoffState(explicit);
      return bool(
        raw.handoffRequested ?? raw.handoff_requested ?? raw.handoff,
        false,
      )
        ? "pending"
        : "none";
    })(),
    canResumeAutomation: (() => {
      const flag =
        raw.canResumeAutomation ??
        raw.can_resume_automation ??
        raw.authorisedCorrection;
      if (flag != null && flag !== "") return bool(flag, false);

      // Collection often omits this flag. Pending human handoff is resumable
      // unless the lead opted out (STOP) — resume API still enforces auth.
      const optedOut = bool(raw.optedOut ?? raw.opted_out, false);
      if (optedOut) return false;
      const status = str(raw.status ?? raw.leadStatus ?? raw.state).toLowerCase();
      const handoffState = str(raw.handoffState ?? raw.handoff_state).toLowerCase();
      const handoffPending =
        handoffState === "pending" ||
        status === "human handoff" ||
        bool(
          raw.handoffRequested ?? raw.handoff_requested ?? raw.handoff,
          false,
        );
      return handoffPending;
    })(),
    suggestedReply: (() => {
      const draft = str(
        raw.suggestedReply ??
          raw.suggested_reply ??
          raw.aiReply ??
          raw.ai_reply ??
          raw.draftReply ??
          raw.draft_reply ??
          raw.suggestedResponse ??
          raw.suggested_response,
      ).trim();
      return draft || null;
    })(),
  };
}

export function mapWhatsAppMessage(
  raw: Record<string, unknown>,
  fallbackLeadId = "",
): WhatsAppThreadMessage {
  const roleRaw = str(
    raw.role ??
      raw.sender ??
      raw.from ??
      raw.author ??
      raw.actor ??
      raw.speaker,
  ).toLowerCase();
  const directionRaw = str(
    raw.direction ?? raw.side ?? raw.channelDirection ?? raw.type,
  ).toLowerCase();
  let role: WhatsAppMsgRole = "system";
  if (
    roleRaw.includes("lead") ||
    roleRaw.includes("user") ||
    roleRaw.includes("customer") ||
    roleRaw.includes("contact") ||
    roleRaw.includes("human") ||
    roleRaw === "inbound" ||
    roleRaw === "in" ||
    directionRaw === "inbound" ||
    directionRaw === "in" ||
    directionRaw === "received" ||
    directionRaw === "incoming"
  ) {
    role = "lead";
  } else if (
    roleRaw.includes("joe") ||
    roleRaw.includes("agent") ||
    roleRaw.includes("bot") ||
    roleRaw.includes("assistant") ||
    roleRaw.includes("rep") ||
    roleRaw.includes("admin") ||
    roleRaw.includes("operator") ||
    roleRaw === "outbound" ||
    roleRaw === "out" ||
    roleRaw === "worker" ||
    directionRaw === "outbound" ||
    directionRaw === "out" ||
    directionRaw === "sent" ||
    directionRaw === "outgoing"
  ) {
    role = "joe";
  } else if (roleRaw.includes("system") || roleRaw.includes("event")) {
    role = "system";
  } else if (bool(raw.inbound ?? raw.isInbound ?? raw.is_inbound, false)) {
    role = "lead";
  } else if (bool(raw.outbound ?? raw.isOutbound ?? raw.is_outbound, false)) {
    role = "joe";
  } else if (roleRaw || directionRaw) {
    // Unknown non-empty sender → treat as lead so bubbles stay left/right, not centered system pills
    role = "lead";
  }

  const statusRaw = str(raw.status ?? raw.deliveryStatus).toLowerCase();
  let status: WhatsAppMsgStatus | undefined;
  if (statusRaw.includes("read")) status = "read";
  else if (statusRaw.includes("deliver")) status = "delivered";
  else if (statusRaw.includes("sent")) status = "sent";

  return {
    id: str(
      raw.id ?? raw.messageId ?? raw.message_id,
      `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ),
    leadId: str(raw.leadId ?? raw.lead_id, fallbackLeadId),
    role,
    body: str(raw.body ?? raw.text ?? raw.content ?? raw.message),
    at: str(
      raw.at ??
        raw.createdAt ??
        raw.created_at ??
        raw.sentAt ??
        raw.sent_at ??
        raw.timestamp,
      new Date().toISOString(),
    ),
    status,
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
    id: str(
      raw.id ??
        raw.webinarId ??
        raw.webinar_id ??
        raw._id ??
        raw.uuid ??
        raw.externalId ??
        raw.external_id,
    ),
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
    url: str(raw.url ?? raw.eventUrl ?? raw.event_url ?? raw.link) || undefined,
    relevanceApproved:
      raw.relevanceApproved == null && raw.relevance_approved == null
        ? true
        : bool(raw.relevanceApproved ?? raw.relevance_approved, true),
  };
}

export type WhatsAppLeadCreateInput = {
  name: string;
  phone: string;
  source?: string;
  email?: string;
  market?: string;
  budget?: number | null;
  assignedRep?: string;
  externalId?: string;
  consent?: { source?: string; capturedAt?: string };
};

export type WhatsAppBookingInput = {
  /** Timezone-aware ISO datetime — when the lead booked (not meeting time). */
  bookedAt: string;
  /** Opaque token: letters, digits, and . _ : - only. */
  reference: string;
  owner?: string;
};

/** Qiko BookingIn reference alphabet. */
export const WHATSAPP_BOOKING_REFERENCE_RE = /^[A-Za-z0-9._:-]+$/;

/** Convert datetime-local / picker value to UTC ISO with timezone (…Z). */
export function toAwareBookingIso(localValue: string): string | null {
  const raw = localValue.trim();
  if (!raw) return null;
  const parsed = new Date(raw.includes("T") ? raw : `${raw}T00:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

export type WhatsAppLeadImportResult = {
  dryRun: boolean;
  created: number;
  updated: number;
  skipped: number;
  errors: string[];
  rows: Record<string, unknown>[];
  message: string;
  raw: Record<string, unknown>;
};

export function mapKnowledgeDocument(
  raw: Record<string, unknown>,
): KnowledgeDocument {
  const statusRaw = str(raw.status ?? raw.state, "approved").toLowerCase();
  let status: KnowledgeDocStatus = "approved";
  if (statusRaw.includes("process")) status = "processing";
  else if (statusRaw.includes("fail")) status = "failed";
  else if (statusRaw.includes("upload")) status = "uploading";
  else if (statusRaw.includes("pend") || statusRaw.includes("draft"))
    status = "processing";

  const sizeBytes = num(raw.sizeBytes ?? raw.size_bytes ?? raw.size, NaN);
  const sizeLabel =
    str(raw.sizeLabel ?? raw.size_label) ||
    (Number.isFinite(sizeBytes)
      ? sizeBytes >= 1024 * 1024
        ? `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.max(1, Math.round(sizeBytes / 1024))} KB`
      : "-");

  return {
    id: str(raw.docId ?? raw.doc_id ?? raw.id),
    title: str(
      raw.title ?? raw.name ?? raw.docId ?? raw.doc_id ?? raw.id,
      "Untitled document",
    ),
    source: str(raw.source).toLowerCase() === "cms" ? "cms" : "upload",
    status,
    // Prefer real timestamps only — null updatedAt must stay empty (UI shows "-").
    uploadedAt: str(
      raw.uploadedAt ??
        raw.uploaded_at ??
        raw.createdAt ??
        raw.created_at ??
        raw.updatedAt,
    ),
    uploadedBy: str(raw.uploadedBy ?? raw.uploaded_by ?? raw.author, "API"),
    sizeLabel,
    failureReason:
      raw.failureReason == null && raw.failure_reason == null && raw.error == null
        ? null
        : str(raw.failureReason ?? raw.failure_reason ?? raw.error),
    progress:
      raw.progress == null
        ? null
        : Math.max(0, Math.min(100, num(raw.progress))),
  };
}

export async function fetchWhatsAppLeads(query?: {
  limit?: number;
  offset?: number;
  q?: string;
  status?: string;
}): Promise<{ items: WhatsAppLead[]; total: number; message: string }> {
  if (USE_MOCK_DATA) return mock.mockListLeads(query);
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    paths.leads,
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
  if (USE_MOCK_DATA) return mock.mockGetLead(leadId);
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    paths.lead(leadId),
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
  if (USE_MOCK_DATA) return mock.mockCreateLead(input);
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    paths.leads,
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

export async function handoffWhatsAppLead(
  leadId: string,
  reason: string,
): Promise<{ lead: WhatsAppLead | null; message: string }> {
  if (USE_MOCK_DATA) return mock.mockHandoffLead(leadId, reason);
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    paths.leadHandoff(leadId),
    { method: "POST", body: { reason } },
  );
  const data = unwrapData(raw);
  if (!data) return { lead: null, message: raw.message || "Handoff requested." };
  const rec = asRecord(data);
  const nested =
    typeof rec.lead === "object" && rec.lead !== null
      ? asRecord(rec.lead)
      : rec;
  const lead = mapWhatsAppLead(nested);
  return {
    lead: lead.id ? lead : null,
    message: raw.message || "Handoff requested — Joe paused.",
  };
}

export async function resumeWhatsAppLeadHandoff(
  leadId: string,
): Promise<{ lead: WhatsAppLead | null; message: string }> {
  if (USE_MOCK_DATA) return mock.mockResumeLead(leadId);
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    paths.leadHandoffResume(leadId),
    { method: "POST", body: {} },
  );
  const data = unwrapData(raw);
  if (!data) return { lead: null, message: raw.message || "Handoff resumed." };
  const rec = asRecord(data);
  const nested =
    typeof rec.lead === "object" && rec.lead !== null
      ? asRecord(rec.lead)
      : rec;
  const lead = mapWhatsAppLead(nested);
  return {
    lead: lead.id ? lead : null,
    message: raw.message || "Automation resumed.",
  };
}

export async function bookWhatsAppLead(
  leadId: string,
  input: WhatsAppBookingInput,
): Promise<{ lead: WhatsAppLead | null; message: string; recorded?: boolean }> {
  const bookedAt =
    toAwareBookingIso(input.bookedAt) ??
    (input.bookedAt.endsWith("Z") || /[+-]\d{2}:\d{2}$/.test(input.bookedAt)
      ? input.bookedAt
      : null);
  const reference = input.reference.trim();
  if (!bookedAt) {
    throw new ApiError("Booked at must be a valid date-time with timezone.", 422);
  }
  if (!reference || !WHATSAPP_BOOKING_REFERENCE_RE.test(reference)) {
    throw new ApiError(
      "Reference must be an opaque token: letters, digits and . _ : - only.",
      422,
    );
  }
  if (new Date(bookedAt).getTime() > Date.now() + 60_000) {
    throw new ApiError(
      "Booked at must be when they booked — not a future meeting time.",
      422,
    );
  }

  if (USE_MOCK_DATA) {
    return mock.mockBookLead(leadId, { bookedAt, reference, owner: input.owner });
  }

  const body: Record<string, unknown> = {
    bookedAt,
    reference,
  };
  const owner = input.owner?.trim();
  if (owner) body.owner = owner;

  const raw = await apiRequest<ApiEnvelope<unknown>>(paths.leadBooking(leadId), {
    method: "POST",
    body,
  });
  const data = unwrapData(raw);
  if (!data) {
    return { lead: null, message: apiMessage(raw, "Booking recorded.") };
  }
  const rec = asRecord(data);
  const nested =
    typeof rec.lead === "object" && rec.lead !== null
      ? asRecord(rec.lead)
      : rec;
  const lead = mapWhatsAppLead(nested);
  return {
    lead: lead.id ? lead : null,
    recorded: bool(rec.recorded, true),
    message: apiMessage(
      raw,
      bool(rec.recorded, true)
        ? "Booking recorded."
        : "Booking already recorded for this reference.",
    ),
  };
}

function mapLeadImportResult(
  data: unknown,
  dryRun: boolean,
  message: string,
): WhatsAppLeadImportResult {
  const rec = asRecord(data);
  const rows = listPayload(data, [
    "rows",
    "leads",
    "items",
    "results",
    "preview",
    "errors",
  ]).filter((row) => !("message" in row && Object.keys(row).length === 1));
  const errorRows = listPayload(data, ["errors", "failures", "issues"]);
  return {
    dryRun: bool(rec.dryRun ?? rec.dry_run, dryRun),
    created: num(rec.created ?? rec.inserted ?? rec.createdCount),
    updated: num(rec.updated ?? rec.updatedCount),
    skipped: num(rec.skipped ?? rec.skippedCount),
    errors: errorRows
      .map((row) => str(row.message ?? row.error ?? row.reason ?? JSON.stringify(row)))
      .filter(Boolean),
    rows,
    message,
    raw: rec,
  };
}

export async function importWhatsAppLeads(
  file: File,
  options?: { dryRun?: boolean; consentSource?: string },
): Promise<WhatsAppLeadImportResult> {
  const dryRun = options?.dryRun ?? true;
  if (USE_MOCK_DATA) return mock.mockImportLeads(file, options);
  const formData = new FormData();
  formData.append("file", file);
  if (options?.consentSource) {
    formData.append("consentSource", options.consentSource);
  }
  const raw = await apiFormRequest<ApiEnvelope<unknown>>(paths.leadsImport, {
    method: "POST",
    formData,
    query: { dryRun },
  });
  return mapLeadImportResult(
    unwrapData(raw),
    dryRun,
    raw.message || (dryRun ? "Import preview ready." : "Import applied."),
  );
}

export async function fetchWhatsAppLeadMessages(
  leadId: string,
  query?: { limit?: number; offset?: number },
): Promise<{ items: WhatsAppThreadMessage[]; total: number; message: string }> {
  if (USE_MOCK_DATA) return mock.mockListMessages(leadId, query);
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    paths.leadMessages(leadId),
    {
      query: {
        limit: query?.limit ?? 50,
        offset: query?.offset ?? 0,
      },
    },
  );
  const data = unwrapData(raw);
  const rows = listPayload(data, ["messages", "items", "results", "data"]);
  const items = rows
    .map((row) => mapWhatsAppMessage(row, leadId))
    .filter((m) => m.body || m.id)
    .sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const rec = asRecord(data);
  return {
    items,
    total: num(rec.total ?? rec.count, items.length),
    message: raw.message || "Success.",
  };
}

/** Rows per request when walking the whole lead pool. */
export const WHATSAPP_LEAD_PAGE_SIZE = 200;
/** Safety stop so a runaway pool cannot hang the browser. */
export const WHATSAPP_LEAD_POOL_CAP = 5000;

export type WhatsAppLeadPool = {
  items: WhatsAppLead[];
  /** Total the API reports (may exceed `items.length` when truncated). */
  total: number;
  /** True when the cap stopped us before the whole pool was loaded. */
  truncated: boolean;
  message: string;
};

/**
 * Load the whole lead pool by walking pages. A single `limit: 200` call silently
 * dropped everything after the 200th lead, which made queue counts wrong.
 */
export async function fetchAllWhatsAppLeads(options?: {
  max?: number;
  pageSize?: number;
}): Promise<WhatsAppLeadPool> {
  const pageSize = options?.pageSize ?? WHATSAPP_LEAD_PAGE_SIZE;
  const max = options?.max ?? WHATSAPP_LEAD_POOL_CAP;
  const first = await fetchWhatsAppLeads({ limit: pageSize, offset: 0 });
  const byId = new Map<string, WhatsAppLead>();
  const add = (rows: WhatsAppLead[]) => {
    for (const row of rows) if (!byId.has(row.id)) byId.set(row.id, row);
  };
  add(first.items);
  let total = first.total;
  let lastPageFull = first.items.length >= pageSize;

  if (lastPageFull) {
    if (total > first.items.length) {
      // Total is known: fetch the remaining pages a few at a time.
      const offsets: number[] = [];
      for (let o = pageSize; o < Math.min(total, max); o += pageSize) offsets.push(o);
      for (let i = 0; i < offsets.length; i += 4) {
        const batch = await Promise.all(
          offsets
            .slice(i, i + 4)
            .map((offset) => fetchWhatsAppLeads({ limit: pageSize, offset })),
        );
        for (const page of batch) add(page.items);
      }
    } else {
      // The API did not report a larger total: walk until a short page.
      let offset = pageSize;
      while (lastPageFull && byId.size < max) {
        const page = await fetchWhatsAppLeads({ limit: pageSize, offset });
        add(page.items);
        lastPageFull = page.items.length >= pageSize;
        offset += pageSize;
      }
      total = Math.max(total, byId.size);
    }
  }

  let items = [...byId.values()];
  const truncated = items.length >= max && total > max;
  if (items.length > max) items = items.slice(0, max);
  return {
    items,
    total: Math.max(total, items.length),
    truncated,
    message: first.message,
  };
}

/**
 * Open a thread: the first page plus the last page. The API's sort order is not
 * documented, so reading both ends guarantees the newest messages are present
 * whichever way it sorts. `total` says whether older history is still unloaded.
 */
export async function fetchWhatsAppLeadThread(
  leadId: string,
  pageSize = 100,
): Promise<{ items: WhatsAppThreadMessage[]; total: number }> {
  const head = await fetchWhatsAppLeadMessages(leadId, { limit: pageSize, offset: 0 });
  if (head.total <= head.items.length) return { items: head.items, total: head.total };
  const tail = await fetchWhatsAppLeadMessages(leadId, {
    limit: pageSize,
    offset: Math.max(0, head.total - pageSize),
  });
  const byId = new Map<string, WhatsAppThreadMessage>();
  for (const row of [...head.items, ...tail.items]) byId.set(row.id, row);
  return {
    items: [...byId.values()].sort((a, b) => String(a.at).localeCompare(String(b.at))),
    total: head.total,
  };
}

/** Every message in a thread (explicit "load full history"). */
export async function fetchAllWhatsAppLeadMessages(
  leadId: string,
  options?: { max?: number; pageSize?: number },
): Promise<{ items: WhatsAppThreadMessage[]; total: number }> {
  const pageSize = options?.pageSize ?? 100;
  const max = options?.max ?? 2000;
  const first = await fetchWhatsAppLeadMessages(leadId, { limit: pageSize, offset: 0 });
  const byId = new Map<string, WhatsAppThreadMessage>();
  for (const row of first.items) byId.set(row.id, row);
  for (let offset = pageSize; offset < Math.min(first.total, max); offset += pageSize) {
    const page = await fetchWhatsAppLeadMessages(leadId, { limit: pageSize, offset });
    for (const row of page.items) byId.set(row.id, row);
  }
  return {
    items: [...byId.values()].sort((a, b) => String(a.at).localeCompare(String(b.at))),
    total: first.total,
  };
}

export async function deleteWhatsAppWebinarOutcome(
  webinarId: string,
  leadId: string,
): Promise<{ message: string }> {
  if (USE_MOCK_DATA) return mock.mockDeleteWebinarOutcome(webinarId, leadId);
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    paths.webinarOutcome(webinarId, leadId),
    { method: "DELETE" },
  );
  return { message: raw.message || "Outcome removed." };
}

export async function fetchWhatsAppWebinars(query?: {
  limit?: number;
  offset?: number;
}): Promise<{ items: WhatsAppWebinar[]; total: number; message: string }> {
  if (USE_MOCK_DATA) return mock.mockListWebinars(query);
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    paths.webinars,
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
  if (USE_MOCK_DATA) return mock.mockGetWebinar(webinarId);
  // Prefer direct GET when available; fall back to list lookup (Postman has list + nested routes).
  try {
    const raw = await apiRequest<ApiEnvelope<unknown>>(
      paths.webinar(webinarId),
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
  if (USE_MOCK_DATA) return mock.mockCreateWebinar(input);
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    paths.webinars,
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
  if (USE_MOCK_DATA) return mock.mockWebinarMatches(webinarId, query);
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    paths.webinarMatches(webinarId),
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
  if (USE_MOCK_DATA) return mock.mockWebinarMetrics(webinarId);
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    paths.webinarMetrics(webinarId),
  );
  return asRecord(unwrapData(raw));
}

export async function fetchWhatsAppTemplates(query?: {
  active?: boolean;
}): Promise<{ items: Record<string, unknown>[] }> {
  if (USE_MOCK_DATA) return mock.mockListTemplates(query);
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    paths.templates,
    { query: { active: query?.active ?? true } },
  );
  const data = unwrapData(raw);
  return {
    items: listPayload(data, ["templates", "items", "results", "data"]),
  };
}

export async function setWhatsAppTemplateActive(
  templateId: string,
  active: boolean,
): Promise<{ message: string }> {
  if (USE_MOCK_DATA) return mock.mockSetTemplateActive(templateId, active);
  const raw = await apiRequest<ApiEnvelope<unknown>>(paths.template(templateId), {
    method: "PUT",
    body: { active },
  });
  return { message: raw.message || (active ? "Template activated." : "Template deactivated.") };
}

export async function sendWhatsAppWebinarTemplate(
  webinarId: string,
  body: {
    templateName: string;
    language?: string;
    params?: Record<string, unknown>;
    leadIds?: string[];
  },
  idempotencyKey: string,
): Promise<{ message: string }> {
  if (USE_MOCK_DATA) return mock.mockSendWebinarTemplate(webinarId, body);
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    paths.webinarSendTemplate(webinarId),
    {
      method: "POST",
      body: {
        templateName: body.templateName,
        language: body.language ?? "en",
        params: body.params ?? {},
        leadIds: body.leadIds ?? [],
      },
      headers: { "Idempotency-Key": idempotencyKey },
    },
  );
  return { message: raw.message || "Template send queued." };
}

export async function fetchKnowledgeDocuments(): Promise<{
  items: KnowledgeDocument[];
  message: string;
}> {
  if (USE_MOCK_DATA) return mock.mockListDocuments();
  const raw = await apiRequest<ApiEnvelope<unknown>>(knowledgePaths.documents);
  const data = unwrapData(raw);
  const rows = listPayload(data, ["documents", "items", "results", "data"]);
  return {
    items: rows.map(mapKnowledgeDocument).filter((doc) => doc.id),
    message: raw.message || "Success.",
  };
}

/** Qiko knowledge docId: lowercase slug, 1–64 chars. */
export const KNOWLEDGE_DOC_ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

/**
 * Normalize free-text document ids to the Qiko slug pattern.
 * e.g. "test docc" → "test-docc" (spaces/symbols become hyphens).
 */
export function normalizeKnowledgeDocId(value: string): string {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  if (KNOWLEDGE_DOC_ID_RE.test(slug)) return slug;
  const prefixed = `doc-${slug}`.replace(/-+/g, "-").slice(0, 64);
  return KNOWLEDGE_DOC_ID_RE.test(prefixed) ? prefixed : "";
}

export async function putKnowledgeDocument(input: {
  docId: string;
  text: string;
}): Promise<{ document: KnowledgeDocument | null; message: string }> {
  const docId = normalizeKnowledgeDocId(input.docId);
  if (!docId) {
    throw new ApiError(
      "Document id must be a lowercase slug (letters, numbers, hyphens). Example: test-doc",
      422,
    );
  }
  const text = input.text.trim();
  if (!text) {
    throw new ApiError("Document text is required.", 422);
  }
  if (USE_MOCK_DATA) return mock.mockPutDocument({ docId, text });
  const raw = await apiRequest<ApiEnvelope<unknown>>(knowledgePaths.documents, {
    method: "POST",
    body: { docId, text },
  });
  const data = unwrapData(raw);
  if (!data) {
    return {
      document: mapKnowledgeDocument({
        docId,
        title: docId,
        status: "approved",
      }),
      message: apiMessage(raw, "Document saved."),
    };
  }
  const rec = asRecord(data);
  const nested =
    typeof rec.document === "object" && rec.document !== null
      ? asRecord(rec.document)
      : rec;
  return {
    document: mapKnowledgeDocument(nested),
    message: apiMessage(raw, "Document saved."),
  };
}

const KNOWLEDGE_FILE_EXT_RE =
  /\.(pdf|docx|pptx|xlsx|csv|json|jsonl|html?|txt|md)$/i;
const KNOWLEDGE_MAX_BYTES = 25 * 1024 * 1024;

function knowledgeFileMime(file: File, filename: string): string {
  if (file.type) return file.type;
  const lower = filename.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".md")) return "text/markdown";
  if (lower.endsWith(".txt")) return "text/plain";
  if (lower.endsWith(".csv")) return "text/csv";
  if (lower.endsWith(".json") || lower.endsWith(".jsonl")) return "application/json";
  if (lower.endsWith(".html") || lower.endsWith(".htm")) return "text/html";
  return "application/octet-stream";
}

export async function uploadKnowledgeDocumentFile(input: {
  docId: string;
  file: File;
}): Promise<{ document: KnowledgeDocument | null; message: string }> {
  // Always slugify — API 422s on spaces/uppercase ("test docc", etc.).
  const docId = normalizeKnowledgeDocId(input.docId);
  if (!docId) {
    throw new ApiError(
      "Document id must be a lowercase slug (letters, numbers, hyphens). Example: test-doc",
      422,
    );
  }
  if (docId.startsWith("jm-development-")) {
    throw new ApiError(
      "jm-development-* ids belong to sync and cannot be uploaded manually.",
      422,
    );
  }
  if (!input.file || input.file.size <= 0) {
    throw new ApiError("Choose a non-empty file to upload.", 422);
  }
  if (input.file.size > KNOWLEDGE_MAX_BYTES) {
    throw new ApiError("File exceeds the 25 MB upload limit.", 413);
  }
  if (
    input.file.name &&
    !KNOWLEDGE_FILE_EXT_RE.test(input.file.name) &&
    !/^(application\/(pdf|json)|text\/|application\/vnd\.|application\/octet-stream)/i.test(
      input.file.type || "",
    )
  ) {
    throw new ApiError(
      "Unsupported file type. Use PDF, DOCX, PPTX, XLSX, CSV, JSON, HTML, TXT or MD.",
      422,
    );
  }

  if (USE_MOCK_DATA) return mock.mockUploadDocument({ docId, file: input.file });

  const filename = input.file.name || `${docId}.txt`;
  const mime = knowledgeFileMime(input.file, filename);
  // Copy bytes into a fresh File so multipart always has a real payload + filename.
  const bytes = await input.file.arrayBuffer();
  if (bytes.byteLength <= 0) {
    throw new ApiError("Choose a non-empty file to upload.", 422);
  }
  const filePart = new File([bytes], filename, { type: mime });

  // Multipart form-data (same as Postman): docId text + file binary.
  const formData = new FormData();
  formData.append("docId", docId);
  formData.append("file", filePart, filename);

  const raw = await apiFormRequest<ApiEnvelope<unknown>>(
    knowledgePaths.documentFile,
    { method: "POST", formData },
  );
  const data = unwrapData(raw);
  if (!data) {
    return {
      document: mapKnowledgeDocument({
        docId,
        title: input.file.name || docId,
        status: "processing",
      }),
      message: apiMessage(raw, "Document uploaded."),
    };
  }
  const rec = asRecord(data);
  const nested =
    typeof rec.document === "object" && rec.document !== null
      ? asRecord(rec.document)
      : {
          ...rec,
          docId: rec.docId ?? rec.doc_id ?? docId,
          title: rec.title ?? rec.name ?? input.file.name ?? docId,
          status: rec.status ?? "approved",
          passages: rec.passages ?? rec.chunks,
        };
  return {
    document: mapKnowledgeDocument(nested),
    message: apiMessage(raw, "Document uploaded."),
  };
}

export async function deleteKnowledgeDocument(
  docId: string,
): Promise<{ message: string }> {
  if (USE_MOCK_DATA) return mock.mockDeleteDocument(docId);
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    knowledgePaths.document(docId),
    { method: "DELETE" },
  );
  return { message: apiMessage(raw, "Document deleted.") };
}

export async function syncKnowledgeDevelopments(): Promise<{ message: string }> {
  if (USE_MOCK_DATA) return mock.mockSyncDevelopments();
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    knowledgePaths.syncDevelopments,
    { method: "POST", body: {} },
  );
  return { message: raw.message || "Developments sync started." };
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

/** Human-readable one-liner when API omits conversationSummary. */
export function leadTeaserText(lead: WhatsAppLead): string {
  const summary = lead.conversationSummary.trim();
  if (summary) return summary;
  const note = lead.outreachNote.trim();
  if (note) return note;
  const profile = lead.profileNotes.trim();
  if (profile) return profile;

  const parts: string[] = [];
  if (lead.optedOut) {
    parts.push("Opted out of WhatsApp");
  } else if (
    lead.handoffState === "pending" ||
    lead.status === "Human Handoff" ||
    lead.handoffRequested
  ) {
    parts.push("Handoff pending — Joe paused");
  } else if (lead.status === "Active Conversation") {
    parts.push("Active conversation with Joe");
  } else if (lead.status === "High Intent" || lead.status === "Link Sent") {
    parts.push(
      lead.status === "Link Sent"
        ? "Booking link sent — awaiting confirmation"
        : "High intent — ready for a rep",
    );
  } else if (lead.status === "Verified Booked") {
    parts.push("Consultation booking verified");
  } else if (lead.status === "New" || lead.status === "Not Contacted") {
    parts.push("Awaiting first outreach");
  } else {
    parts.push(lead.status);
  }

  if (lead.source) parts.push(lead.source);
  if (lead.market && lead.market !== "Undecided") parts.push(lead.market);
  if (lead.preferredLocations.length) {
    parts.push(lead.preferredLocations.slice(0, 2).join(", "));
  }
  if (lead.assignedRep && lead.assignedRep !== "Unassigned") {
    parts.push(lead.assignedRep);
  }

  return parts.filter(Boolean).join(" · ") || "Lead details available in profile";
}
