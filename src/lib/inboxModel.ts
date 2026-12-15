/**
 * Inbox view-model: Chatwoot's conversation model mapped onto Joe's ownership.
 *
 * Chatwoot status  → here
 *   pending        → Joe owns the chat (automation active)
 *   open           → a person owns the chat (human takeover / paused)
 *   snoozed        → hidden until a time (local until the API has it)
 *   resolved       → closed, booked, or opted out
 *
 * Everything in this file is pure so the list, tabs, folders and notification
 * feed can be unit-tested without React.
 */
import type {
  WhatsAppLead,
  WhatsAppThreadMessage,
  WhatsAppWebinar,
} from "@/data/whatsappWorkerMock";
import {
  leadOrigin,
  leadOriginLabel,
  linkedWebinar,
  type LeadOrigin,
} from "@/lib/whatsappCampaigns";
import {
  automationMode,
  conversationFlags,
  isClosedLead,
  type AutomationMode,
} from "@/lib/whatsappOps";

export type ConversationStatus = "open" | "pending" | "snoozed" | "resolved";
export type Priority = "urgent" | "high" | "medium" | "low" | "none";
export type ListTab = "mine" | "unassigned" | "all";
export type StatusFilter = ConversationStatus | "all";
export type FolderId =
  | "all"
  | "unattended"
  | "needs_person"
  | "overdue"
  | "joe"
  | "follow_up"
  | "booked";
export type SortId = "latest" | "waiting" | "priority";

/** Per-conversation state the API does not hold yet. Stored locally. */
export type ConversationOverrides = {
  assigneeId?: string | null;
  assigneeName?: string | null;
  priority?: Priority;
  labels?: string[];
  snoozedUntil?: string | null;
  /** When the snooze was set; a lead message after this wakes the chat. */
  snoozedAt?: string | null;
  resolvedAt?: string | null;
  /** When the viewer last opened the thread. Drives the unread badge. */
  readAt?: string | null;
};

export type PrivateNote = {
  id: string;
  leadId: string;
  body: string;
  at: string;
  author: string;
};

export type Conversation = {
  id: string;
  lead: WhatsAppLead;
  status: ConversationStatus;
  mode: AutomationMode;
  origin: LeadOrigin;
  originLabel: string;
  webinarTitle: string | null;
  assigneeId: string | null;
  assigneeName: string | null;
  priority: Priority;
  labels: string[];
  lastActivityAt: string | null;
  lastDirection: "in" | "out" | null;
  preview: string;
  unread: boolean;
  unanswered: boolean;
  overdue: boolean;
  followUpDue: boolean;
  /** ISO instant the lead has been waiting since, when waiting on us. */
  waitingSince: string | null;
  snoozedUntil: string | null;
};

export type NotificationKind =
  | "handoff"
  | "overdue"
  | "unanswered"
  | "assigned"
  | "booked";

export type InboxNotification = {
  id: string;
  kind: NotificationKind;
  leadId: string;
  leadName: string;
  title: string;
  detail: string;
  at: string;
  read: boolean;
};

export const PRIORITIES: { id: Priority; label: string }[] = [
  { id: "urgent", label: "Urgent" },
  { id: "high", label: "High" },
  { id: "medium", label: "Medium" },
  { id: "low", label: "Low" },
  { id: "none", label: "None" },
];

const PRIORITY_RANK: Record<Priority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
  none: 4,
};

export const STATUS_COPY: Record<
  ConversationStatus,
  { label: string; detail: string }
> = {
  pending: { label: "Joe", detail: "Joe is replying. Take over when a person is needed." },
  open: { label: "Open", detail: "A person owns this chat. Joe is paused." },
  snoozed: { label: "Snoozed", detail: "Hidden until the snooze ends or the lead writes." },
  resolved: { label: "Resolved", detail: "Closed, booked or opted out." },
};

export const FOLDERS: { id: FolderId; label: string }[] = [
  { id: "all", label: "All conversations" },
  { id: "unattended", label: "Unattended" },
  { id: "needs_person", label: "Needs a person" },
  { id: "overdue", label: "Overdue" },
  { id: "joe", label: "With Joe" },
  { id: "follow_up", label: "Follow-ups" },
  { id: "booked", label: "Booked" },
];

function ms(value: string | null | undefined): number | null {
  if (!value) return null;
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : null;
}

export function normalizeName(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

/** Who holds the lead: a local assignment first, then the API owner fields. */
export function assigneeOf(
  lead: WhatsAppLead,
  overrides?: ConversationOverrides,
): { id: string | null; name: string | null } {
  if (overrides && overrides.assigneeName !== undefined) {
    return {
      id: overrides.assigneeId ?? null,
      name: overrides.assigneeName,
    };
  }
  const owner = lead.ownerName?.trim();
  if (owner) return { id: null, name: owner };
  const rep = lead.assignedRep?.trim();
  if (rep && rep !== "Unassigned") return { id: null, name: rep };
  return { id: null, name: null };
}

export function conversationStatus(
  lead: WhatsAppLead,
  overrides: ConversationOverrides | undefined,
  now = Date.now(),
): ConversationStatus {
  const snoozedUntil = ms(overrides?.snoozedUntil);
  const latestLeadMessage = ms(lead.lastResponseAt);
  // A lead writing after the snooze was set wakes the conversation.
  const snoozedAt = ms(overrides?.snoozedAt);
  const wokeUp =
    snoozedAt != null && latestLeadMessage != null && latestLeadMessage > snoozedAt;
  if (snoozedUntil != null && snoozedUntil > now && !wokeUp) return "snoozed";
  if (overrides?.resolvedAt) {
    const resolvedAtMs = ms(overrides.resolvedAt) ?? 0;
    // A new inbound message after resolving reopens it (Chatwoot behaviour).
    if (latestLeadMessage == null || latestLeadMessage <= resolvedAtMs) {
      return "resolved";
    }
  }
  const mode = automationMode(lead);
  if (mode === "blocked" || isClosedLead(lead)) return "resolved";
  if (mode === "human" || mode === "paused") return "open";
  return "pending";
}

export function buildConversation(
  lead: WhatsAppLead,
  input: {
    webinars: WhatsAppWebinar[];
    overrides?: ConversationOverrides;
    slaMinutes: number;
    now?: number;
  },
): Conversation {
  const now = input.now ?? Date.now();
  const overrides = input.overrides;
  const flags = conversationFlags(lead, input.slaMinutes, now);
  const origin = leadOrigin(lead, input.webinars);
  const webinar = linkedWebinar(lead, input.webinars);
  const assignee = assigneeOf(lead, overrides);
  const inAt = ms(lead.lastResponseAt);
  const outAt = ms(lead.lastContactedAt);
  const lastDirection: Conversation["lastDirection"] =
    inAt == null && outAt == null
      ? null
      : (inAt ?? -1) >= (outAt ?? -1)
        ? "in"
        : "out";
  const lastActivityAt =
    lastDirection === "in"
      ? lead.lastResponseAt
      : lastDirection === "out"
        ? lead.lastContactedAt
        : null;
  const readAt = ms(overrides?.readAt);
  const unread =
    inAt != null && (readAt == null || inAt > readAt) && !isClosedLead(lead);
  const labels = [
    ...new Set([
      leadOriginLabel(origin),
      ...(lead.market && lead.market !== "Undecided" ? [lead.market] : []),
      ...(overrides?.labels ?? []),
    ]),
  ];
  const summary = lead.conversationSummary.trim();
  const preview =
    summary ||
    lead.outreachNote.trim() ||
    lead.profileNotes.trim() ||
    (lead.inbound ? "Inbound WhatsApp message" : "No messages yet");

  return {
    id: lead.id,
    lead,
    status: conversationStatus(lead, overrides, now),
    mode: flags.mode,
    origin,
    originLabel: leadOriginLabel(origin),
    webinarTitle: webinar?.title ?? null,
    assigneeId: assignee.id,
    assigneeName: assignee.name,
    priority: overrides?.priority ?? (flags.overdue ? "high" : "none"),
    labels,
    lastActivityAt,
    lastDirection,
    preview,
    unread,
    unanswered: flags.unanswered,
    overdue: flags.overdue,
    followUpDue: flags.followUpDue,
    waitingSince: flags.unanswered ? lead.lastResponseAt : null,
    snoozedUntil: overrides?.snoozedUntil ?? null,
  };
}

export function matchesTab(
  conversation: Conversation,
  tab: ListTab,
  viewerName: string | null | undefined,
): boolean {
  if (tab === "all") return true;
  if (tab === "unassigned") return !conversation.assigneeName;
  return (
    Boolean(viewerName) &&
    normalizeName(conversation.assigneeName) === normalizeName(viewerName)
  );
}

export function matchesFolder(
  conversation: Conversation,
  folder: FolderId,
): boolean {
  switch (folder) {
    case "all":
      return true;
    case "unattended":
      return conversation.unanswered;
    case "needs_person":
      return conversation.status === "open";
    case "overdue":
      return conversation.overdue;
    case "joe":
      return conversation.status === "pending";
    case "follow_up":
      return conversation.followUpDue;
    case "booked":
      return (
        conversation.lead.bookingState === "verified" ||
        conversation.lead.status === "Verified Booked"
      );
  }
}

export function matchesStatus(
  conversation: Conversation,
  status: StatusFilter,
): boolean {
  if (status === "all") return true;
  return conversation.status === status;
}

export function matchesSearch(conversation: Conversation, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const lead = conversation.lead;
  const haystack = [
    lead.name,
    lead.phone,
    lead.email,
    lead.source,
    conversation.preview,
    conversation.webinarTitle ?? "",
    conversation.assigneeName ?? "",
    ...conversation.labels,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(q);
}

export type ListQuery = {
  tab: ListTab;
  status: StatusFilter;
  folder: FolderId;
  label?: string | null;
  assignee?: string | null;
  search?: string;
  viewerName?: string | null;
  sort?: SortId;
};

export function filterConversations(
  conversations: Conversation[],
  query: ListQuery,
): Conversation[] {
  const label = normalizeName(query.label);
  const assignee = normalizeName(query.assignee);
  const result = conversations.filter((conversation) => {
    if (!matchesTab(conversation, query.tab, query.viewerName)) return false;
    if (!matchesStatus(conversation, query.status)) return false;
    if (!matchesFolder(conversation, query.folder)) return false;
    if (label && !conversation.labels.some((l) => normalizeName(l) === label)) {
      return false;
    }
    if (assignee && normalizeName(conversation.assigneeName) !== assignee) {
      return false;
    }
    if (!matchesSearch(conversation, query.search ?? "")) return false;
    return true;
  });
  return sortConversations(result, query.sort ?? "latest");
}

export function sortConversations(
  conversations: Conversation[],
  sort: SortId,
): Conversation[] {
  const byLatest = (a: Conversation, b: Conversation) =>
    (ms(b.lastActivityAt) ?? 0) - (ms(a.lastActivityAt) ?? 0);
  const rows = [...conversations];
  if (sort === "waiting") {
    rows.sort((a, b) => {
      const aw = ms(a.waitingSince);
      const bw = ms(b.waitingSince);
      if (aw != null && bw != null) return aw - bw;
      if (aw != null) return -1;
      if (bw != null) return 1;
      return byLatest(a, b);
    });
    return rows;
  }
  if (sort === "priority") {
    rows.sort((a, b) => {
      const rank = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      return rank !== 0 ? rank : byLatest(a, b);
    });
    return rows;
  }
  rows.sort(byLatest);
  return rows;
}

export function tabCounts(
  conversations: Conversation[],
  viewerName: string | null | undefined,
): Record<ListTab, number> {
  const live = conversations.filter((c) => c.status !== "resolved");
  return {
    mine: live.filter((c) => matchesTab(c, "mine", viewerName)).length,
    unassigned: live.filter((c) => matchesTab(c, "unassigned", viewerName)).length,
    all: live.length,
  };
}

export function folderCounts(
  conversations: Conversation[],
): Record<FolderId, number> {
  const out = {} as Record<FolderId, number>;
  for (const folder of FOLDERS) {
    out[folder.id] = conversations.filter(
      (c) => matchesFolder(c, folder.id) && (folder.id === "booked" || c.status !== "resolved"),
    ).length;
  }
  return out;
}

export function labelCounts(conversations: Conversation[]): { label: string; count: number }[] {
  const map = new Map<string, number>();
  for (const c of conversations) {
    for (const label of c.labels) map.set(label, (map.get(label) ?? 0) + 1);
  }
  return [...map.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export function assigneeCounts(
  conversations: Conversation[],
): { name: string; count: number }[] {
  const map = new Map<string, number>();
  for (const c of conversations) {
    if (!c.assigneeName || c.status === "resolved") continue;
    map.set(c.assigneeName, (map.get(c.assigneeName) ?? 0) + 1);
  }
  return [...map.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** Merge private notes into the message timeline by time. */
export type TimelineRow =
  | { kind: "day"; key: string; at: string }
  | { kind: "message"; key: string; message: WhatsAppThreadMessage }
  | { kind: "note"; key: string; note: PrivateNote };

export function buildTimeline(
  messages: WhatsAppThreadMessage[],
  notes: PrivateNote[],
  dayKey: (at: string) => string,
): TimelineRow[] {
  const items: TimelineRow[] = [
    ...messages.map((message) => ({
      kind: "message" as const,
      key: message.id,
      message,
    })),
    ...notes.map((note) => ({ kind: "note" as const, key: note.id, note })),
  ];
  items.sort((a, b) => {
    const at = a.kind === "message" ? a.message.at : a.kind === "note" ? a.note.at : "";
    const bt = b.kind === "message" ? b.message.at : b.kind === "note" ? b.note.at : "";
    return String(at).localeCompare(String(bt));
  });
  const rows: TimelineRow[] = [];
  let lastDay = "";
  for (const item of items) {
    const at = item.kind === "message" ? item.message.at : item.kind === "note" ? item.note.at : "";
    const day = dayKey(at);
    if (day !== lastDay) {
      lastDay = day;
      rows.push({ kind: "day", key: `day-${day}`, at });
    }
    rows.push(item);
  }
  return rows;
}

/**
 * Notification feed derived from conversation state. Ids are stable per
 * lead + kind + triggering instant so read state survives polling.
 */
export function deriveNotifications(
  conversations: Conversation[],
  input: {
    viewerName?: string | null;
    readIds: ReadonlySet<string>;
    now?: number;
  },
): InboxNotification[] {
  const out: InboxNotification[] = [];
  const push = (
    c: Conversation,
    kind: NotificationKind,
    at: string | null,
    title: string,
    detail: string,
  ) => {
    const stamp = at ?? "";
    const id = `${c.id}:${kind}:${stamp}`;
    out.push({
      id,
      kind,
      leadId: c.id,
      leadName: c.lead.name,
      title,
      detail,
      at: stamp || new Date(input.now ?? Date.now()).toISOString(),
      read: input.readIds.has(id),
    });
  };
  for (const c of conversations) {
    if (c.status === "resolved" && c.lead.bookingState !== "verified") continue;
    if (c.status === "open") {
      push(
        c,
        "handoff",
        c.lastActivityAt,
        "Needs a person",
        c.lead.conflictReason?.trim() || "Joe handed this conversation over.",
      );
    }
    if (c.overdue) {
      push(c, "overdue", c.waitingSince, "Reply overdue", c.preview);
    } else if (c.unanswered) {
      push(c, "unanswered", c.waitingSince, "Waiting on a reply", c.preview);
    }
    if (
      input.viewerName &&
      c.assigneeName &&
      normalizeName(c.assigneeName) === normalizeName(input.viewerName) &&
      c.unread
    ) {
      push(c, "assigned", c.lastActivityAt, "New message on your lead", c.preview);
    }
    if (c.lead.bookingState === "verified") {
      push(
        c,
        "booked",
        c.lastActivityAt,
        "Consultation booked",
        c.lead.bookingEvidence?.trim() || "Booking verified.",
      );
    }
  }
  const seen = new Set<string>();
  return out
    .filter((n) => (seen.has(n.id) ? false : (seen.add(n.id), true)))
    .sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

export function shortId(id: string): string {
  const tail = id.replace(/[^a-z0-9]/gi, "").slice(-6);
  return tail ? `#${tail.toUpperCase()}` : "";
}
