import { useEffect, useState } from "react";
import type {
  WhatsAppLead,
  WhatsAppThreadMessage,
} from "@/data/whatsappWorkerMock";

/** Operator-facing clock for Joseph Mews conversations. */
export const WHATSAPP_TIME_ZONE = "Europe/London";

const SLA_KEY = "jm.wa.replySlaMinutes";
const SLA_EVENT = "jm-wa-sla";

export const REPLY_SLA_OPTIONS = [
  { minutes: 15, label: "15 minutes" },
  { minutes: 30, label: "30 minutes" },
  { minutes: 60, label: "1 hour" },
  { minutes: 120, label: "2 hours" },
  { minutes: 240, label: "4 hours" },
] as const;

export type AutomationMode = "active" | "paused" | "human" | "blocked";

export type InboxGroup =
  | "overdue"
  | "unanswered"
  | "handoff"
  | "follow_up"
  | "automated"
  | "other";

export type ConversationFlags = {
  mode: AutomationMode;
  unanswered: boolean;
  overdue: boolean;
  followUpDue: boolean;
  handoff: boolean;
};

export type SuggestedReply = {
  id: string;
  label: string;
  text: string;
  /** True when the text came from the API, not a local starter. */
  fromJoe: boolean;
};

const AUTOMATION_COPY: Record<
  AutomationMode,
  { label: string; detail: string }
> = {
  active: {
    label: "Joe is replying",
    detail: "Automation is on. A manual reply pauses Joe until you hand it back.",
  },
  paused: {
    label: "Automation paused",
    detail: "Joe is not replying. Hand the chat back when you are ready.",
  },
  human: {
    label: "You're in control",
    detail: "Human takeover. Joe will not auto-reply until you resume.",
  },
  blocked: {
    label: "Do not message",
    detail: "This lead opted out. WhatsApp stays off.",
  },
};

export function leadChatHref(id: string): string {
  return `/whatsapp/leads/${encodeURIComponent(id)}?chat=1`;
}

export function automationMode(lead: WhatsAppLead): AutomationMode {
  if (lead.optedOut || lead.status === "Opted Out") return "blocked";
  if (lead.handoffState === "failed") return "paused";
  const human =
    lead.status === "Human Handoff" ||
    lead.handoffState === "pending" ||
    lead.handoffRequested;
  if (human && !lead.canResumeAutomation) return "paused";
  if (human) return "human";
  return "active";
}

export function automationLabel(mode: AutomationMode): string {
  return AUTOMATION_COPY[mode].label;
}

export function automationDetail(mode: AutomationMode): string {
  return AUTOMATION_COPY[mode].detail;
}

export function isClosedLead(lead: WhatsAppLead): boolean {
  return (
    lead.optedOut ||
    lead.status === "Opted Out" ||
    lead.status === "Closed" ||
    lead.status === "Verified Booked" ||
    lead.bookingState === "verified"
  );
}

/** Parse API instants. Zone-less values are UTC — Qiko stores UTC without a suffix. */
export function parseApiInstant(value: string | null | undefined): Date | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^\d{10,13}$/.test(trimmed)) {
    const n = Number(trimmed);
    const ms = trimmed.length <= 10 ? n * 1000 : n;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const hasZone = /(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(trimmed);
  const normalized = trimmed.includes("T") ? trimmed : trimmed.replace(" ", "T");
  const iso = hasZone ? normalized : `${normalized}Z`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatUkDateTime(value: string | null | undefined): string {
  const d = parseApiInstant(value);
  if (!d) return value?.trim() ? value : "—";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: WHATSAPP_TIME_ZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(d);
}

export function formatUkTime(value: string | null | undefined): string {
  const d = parseApiInstant(value);
  if (!d) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: WHATSAPP_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(d);
}

export function formatUkDay(value: string | null | undefined): string {
  const d = parseApiInstant(value);
  if (!d) return value ?? "—";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: WHATSAPP_TIME_ZONE,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(d);
}

export function londonDateKey(value: string | null | undefined): string {
  const d = parseApiInstant(value);
  if (!d) return value ?? "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: WHATSAPP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export function formatRelativeTime(
  value: string | null | undefined,
  now = Date.now(),
): string {
  const d = parseApiInstant(value);
  if (!d) return "No time yet";
  const mins = Math.round(Math.abs(now - d.getTime()) / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 14) return `${days}d ago`;
  return formatUkDateTime(value);
}

export function formatWait(
  value: string | null | undefined,
  now = Date.now(),
): string {
  const d = parseApiInstant(value);
  if (!d) return "";
  const mins = Math.max(0, Math.round((now - d.getTime()) / 60_000));
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hours < 48) return rem ? `${hours}h ${rem}m` : `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

function instantMs(value: string | null | undefined): number | null {
  const d = parseApiInstant(value);
  return d ? d.getTime() : null;
}

export function readReplySlaMinutes(): number {
  try {
    const n = Number(localStorage.getItem(SLA_KEY));
    if (REPLY_SLA_OPTIONS.some((option) => option.minutes === n)) return n;
  } catch {
    /* private mode */
  }
  return 30;
}

export function writeReplySlaMinutes(minutes: number): void {
  if (!REPLY_SLA_OPTIONS.some((option) => option.minutes === minutes)) return;
  try {
    localStorage.setItem(SLA_KEY, String(minutes));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(SLA_EVENT));
}

export function useReplySla(): [number, (minutes: number) => void] {
  const [minutes, setMinutes] = useState(readReplySlaMinutes);
  useEffect(() => {
    const sync = () => setMinutes(readReplySlaMinutes());
    window.addEventListener(SLA_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SLA_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return [minutes, writeReplySlaMinutes];
}

export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function conversationFlags(
  lead: WhatsAppLead,
  slaMinutes: number,
  now = Date.now(),
): ConversationFlags {
  const mode = automationMode(lead);
  const responseAt = instantMs(lead.lastResponseAt);
  const contactedAt = instantMs(lead.lastContactedAt);
  const slaMs = slaMinutes * 60_000;
  const waitingOnUs =
    responseAt != null && (contactedAt == null || responseAt > contactedAt);
  const unanswered = waitingOnUs && !isClosedLead(lead);
  const overdue = unanswered && now - (responseAt ?? now) > slaMs;
  const followUpDue =
    !waitingOnUs &&
    !isClosedLead(lead) &&
    contactedAt != null &&
    now - contactedAt > slaMs;
  return {
    mode,
    unanswered,
    overdue,
    followUpDue,
    handoff: mode === "human" || mode === "paused",
  };
}

export function inboxGroup(
  lead: WhatsAppLead,
  slaMinutes: number,
  now = Date.now(),
): InboxGroup {
  const flags = conversationFlags(lead, slaMinutes, now);
  if (flags.overdue) return "overdue";
  if (flags.unanswered) return "unanswered";
  if (flags.handoff) return "handoff";
  if (flags.followUpDue) return "follow_up";
  if (flags.mode === "active" && !isClosedLead(lead)) return "automated";
  return "other";
}

export function waitingSummary(
  lead: WhatsAppLead,
  slaMinutes: number,
  now = Date.now(),
): string | null {
  const flags = conversationFlags(lead, slaMinutes, now);
  if (flags.overdue) {
    const wait = formatWait(lead.lastResponseAt, now);
    return wait ? `Reply overdue · ${wait}` : "Reply overdue";
  }
  if (flags.unanswered) {
    return `Waiting on you · ${formatRelativeTime(lead.lastResponseAt, now)}`;
  }
  if (flags.handoff) return "Needs a person";
  if (flags.followUpDue) {
    const wait = formatWait(lead.lastContactedAt, now);
    return wait ? `Follow-up due · ${wait}` : "Follow-up due";
  }
  return null;
}

export type OpsTaskKind = "overdue" | "handoff" | "unanswered" | "follow_up";

export type OpsTask = {
  lead: WhatsAppLead;
  kind: OpsTaskKind;
  title: string;
  detail: string;
};

const TASK_ORDER: Record<OpsTaskKind, number> = {
  overdue: 0,
  handoff: 1,
  unanswered: 2,
  follow_up: 3,
};

export function outstandingTasks(
  leads: WhatsAppLead[],
  slaMinutes: number,
  now = Date.now(),
): OpsTask[] {
  const tasks: OpsTask[] = [];
  for (const lead of leads) {
    if (isClosedLead(lead)) continue;
    const flags = conversationFlags(lead, slaMinutes, now);
    if (flags.overdue) {
      const wait = formatWait(lead.lastResponseAt, now);
      tasks.push({
        lead,
        kind: "overdue",
        title: "Reply overdue",
        detail: wait
          ? `Lead spoke ${wait} ago. Alert is ${slaMinutes}m.`
          : "Lead is waiting past the reply alert.",
      });
    } else if (flags.handoff) {
      tasks.push({
        lead,
        kind: "handoff",
        title: automationLabel(flags.mode),
        detail: "Open the chat, reply, or hand it back to Joe.",
      });
    } else if (flags.unanswered) {
      tasks.push({
        lead,
        kind: "unanswered",
        title: "Unanswered",
        detail: `Lead spoke ${formatRelativeTime(lead.lastResponseAt, now)}.`,
      });
    } else if (flags.followUpDue) {
      const wait = formatWait(lead.lastContactedAt, now);
      tasks.push({
        lead,
        kind: "follow_up",
        title: "Follow-up due",
        detail: wait
          ? `No reply since you wrote ${wait} ago.`
          : "No reply since the last outbound message.",
      });
    }
  }
  return tasks.sort((a, b) => {
    const rank = TASK_ORDER[a.kind] - TASK_ORDER[b.kind];
    if (rank !== 0) return rank;
    return a.lead.name.localeCompare(b.lead.name);
  });
}

export function handoffLeads(leads: WhatsAppLead[]): WhatsAppLead[] {
  return leads
    .filter((lead) => {
      const mode = automationMode(lead);
      return mode === "human" || mode === "paused";
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function suggestedReplies(
  lead: WhatsAppLead,
  messages: WhatsAppThreadMessage[],
): SuggestedReply[] {
  if (lead.optedOut || lead.status === "Opted Out") return [];
  const out: SuggestedReply[] = [];
  const apiDraft = lead.suggestedReply?.trim();
  if (apiDraft) {
    out.push({
      id: "joe",
      label: "Joe's draft",
      text: apiDraft,
      fromJoe: true,
    });
  }

  const lastLead = [...messages]
    .reverse()
    .find((message) => message.role === "lead" && message.body.trim());
  const first = lead.name.trim().split(/\s+/)[0] || "there";
  const market =
    lead.market && lead.market !== "Undecided" ? lead.market : "property";

  if (!apiDraft && lastLead) {
    const askingBooking =
      lead.status === "High Intent" ||
      lead.status === "Link Sent" ||
      lead.status === "Awaiting Booking" ||
      lead.bookingState === "link_sent" ||
      lead.bookingState === "awaiting";
    const text = askingBooking
      ? `Thanks ${first}. I can get a consultation in the diary${lead.assignedRep ? ` with ${lead.assignedRep}` : ""} — shall I send the booking link?`
      : `Thanks ${first}. I've got your note and I'll reply with a clear next step on ${market}.`;
    out.push({
      id: "starter",
      label: "Suggested reply",
      text,
      fromJoe: false,
    });
  } else if (!apiDraft && !lastLead) {
    out.push({
      id: "opener",
      label: "Suggested opener",
      text: `Hi ${first}, this is Joseph Mews on WhatsApp. You asked about ${market} — what budget range are you working to?`,
      fromJoe: false,
    });
  }

  return out.slice(0, 2);
}
