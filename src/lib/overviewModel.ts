/**
 * Pure helpers for the Agents Overview live board (Chatwoot "Reports > Overview" shape):
 * counters, per-consultant workload and the needs-attention feed.
 * Everything derives from inbox conversations so the numbers match the inbox folders.
 */
import type { InternalUser } from "@/models";
import { normalizeName, type Conversation } from "@/lib/inboxModel";

export type OverviewCounters = {
  /** A person owns the chat (Chatwoot "open"). */
  open: number;
  /** Joe owns the chat (Chatwoot "pending"). */
  pending: number;
  /** Lead wrote last and nobody has replied yet. */
  unattended: number;
  /** Unattended past the reply SLA. */
  overdue: number;
  /** Live chats with no consultant on them. */
  unassigned: number;
  snoozed: number;
  resolved: number;
  /** Verified bookings in the pool. */
  booked: number;
};

const LIVE: ReadonlySet<Conversation["status"]> = new Set(["open", "pending"]);

export function overviewCounters(conversations: Conversation[]): OverviewCounters {
  const c: OverviewCounters = {
    open: 0,
    pending: 0,
    unattended: 0,
    overdue: 0,
    unassigned: 0,
    snoozed: 0,
    resolved: 0,
    booked: 0,
  };
  for (const row of conversations) {
    if (row.status === "open") c.open += 1;
    else if (row.status === "pending") c.pending += 1;
    else if (row.status === "snoozed") c.snoozed += 1;
    else c.resolved += 1;
    if (LIVE.has(row.status)) {
      if (row.unanswered) c.unattended += 1;
      if (row.overdue) c.overdue += 1;
      if (!row.assigneeName) c.unassigned += 1;
    }
    if (row.lead.bookingState === "verified") c.booked += 1;
  }
  return c;
}

export type Presence = "available" | "invited" | "offline";

export type AgentWorkload = {
  id: string;
  name: string;
  email: string;
  presence: Presence;
  /** Chats this person owns right now. */
  open: number;
  /** Chats in their name where the lead is waiting on a reply. */
  unattended: number;
  overdue: number;
  /** Chats in their name Joe is still running. */
  joe: number;
  isViewer: boolean;
};

export const PRESENCE_COPY: Record<Presence, { label: string; dot: string }> = {
  available: { label: "Available", dot: "bg-emerald-400" },
  invited: { label: "Invited", dot: "bg-amber-300" },
  offline: { label: "Offline", dot: "bg-white/30" },
};

export function presenceOf(user: Pick<InternalUser, "status">): Presence {
  if (user.status === "active") return "available";
  if (user.status === "invited") return "invited";
  return "offline";
}

/**
 * One row per consultant, busiest first, then the viewer, then by name.
 * Conversations are matched by assignee name (the lead record stores a name, not an id).
 */
export function agentWorkload(
  conversations: Conversation[],
  agents: InternalUser[],
  viewerName: string | null,
): AgentWorkload[] {
  const viewer = normalizeName(viewerName);
  const rows = agents.map<AgentWorkload>((agent) => {
    const key = normalizeName(agent.name);
    const mine = conversations.filter(
      (c) => LIVE.has(c.status) && (c.assigneeId === agent.id || normalizeName(c.assigneeName) === key),
    );
    return {
      id: agent.id,
      name: agent.name,
      email: agent.email,
      presence: presenceOf(agent),
      open: mine.filter((c) => c.status === "open").length,
      unattended: mine.filter((c) => c.unanswered).length,
      overdue: mine.filter((c) => c.overdue).length,
      joe: mine.filter((c) => c.status === "pending").length,
      isViewer: key !== "" && key === viewer,
    };
  });
  return rows.sort((a, b) => {
    const load = b.open + b.unattended - (a.open + a.unattended);
    if (load !== 0) return load;
    if (a.isViewer !== b.isViewer) return a.isViewer ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

export function presenceCounts(rows: AgentWorkload[]): Record<Presence, number> {
  const counts: Record<Presence, number> = { available: 0, invited: 0, offline: 0 };
  for (const row of rows) counts[row.presence] += 1;
  return counts;
}

export type AttentionRow = {
  conversation: Conversation;
  /** Why it is on the board, in priority order. */
  reason: "handoff" | "overdue" | "unattended" | "follow_up";
  reasonLabel: string;
};

const REASON_ORDER: Record<AttentionRow["reason"], number> = {
  handoff: 0,
  overdue: 1,
  unattended: 2,
  follow_up: 3,
};

/**
 * The action feed: live chats a person must touch, most urgent first.
 * Joe-handled, unanswered chats inside SLA are left out: Joe is on them.
 */
export function attentionFeed(conversations: Conversation[]): AttentionRow[] {
  const rows: AttentionRow[] = [];
  for (const c of conversations) {
    if (!LIVE.has(c.status)) continue;
    if (c.status === "open" && c.mode !== "paused") {
      rows.push({ conversation: c, reason: "handoff", reasonLabel: "Needs a person" });
    } else if (c.overdue) {
      rows.push({ conversation: c, reason: "overdue", reasonLabel: "Reply overdue" });
    } else if (c.status === "open" && c.unanswered) {
      rows.push({ conversation: c, reason: "unattended", reasonLabel: "Waiting on you" });
    } else if (c.followUpDue) {
      rows.push({ conversation: c, reason: "follow_up", reasonLabel: "Follow-up due" });
    }
  }
  return rows.sort((a, b) => {
    const order = REASON_ORDER[a.reason] - REASON_ORDER[b.reason];
    if (order !== 0) return order;
    return String(b.conversation.lastActivityAt ?? "").localeCompare(
      String(a.conversation.lastActivityAt ?? ""),
    );
  });
}
