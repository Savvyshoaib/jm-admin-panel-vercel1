import { describe, expect, it } from "vitest";
import type { WhatsAppLead, WhatsAppThreadMessage } from "@/data/whatsappWorkerMock";
import {
  buildConversation,
  buildTimeline,
  conversationStatus,
  deriveNotifications,
  filterConversations,
  folderCounts,
  sortConversations,
  tabCounts,
  type PrivateNote,
} from "@/lib/inboxModel";

const NOW = new Date("2026-12-15T12:00:00Z").getTime();
const SLA = 30;

function lead(partial: Partial<WhatsAppLead> = {}): WhatsAppLead {
  return {
    id: "lead-1",
    name: "Amina Khan",
    email: "",
    phone: "+447700900123",
    market: "UK",
    budget: null,
    interest: "Unknown",
    readiness: "Unknown",
    status: "Active Conversation",
    source: "",
    assignedRep: "Unassigned",
    conversationSummary: "Asked about Manchester yields",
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
    inbound: true,
    hasConflict: false,
    conflictReason: null,
    ownerStatus: "assigned",
    ownerName: null,
    bookingState: "none",
    bookingEvidence: null,
    handoffState: "none",
    canResumeAutomation: false,
    ...partial,
  };
}

const iso = (minutesAgo: number) => new Date(NOW - minutesAgo * 60_000).toISOString();

describe("conversationStatus", () => {
  it("maps Joe-owned chats to pending and human-owned chats to open", () => {
    expect(conversationStatus(lead(), undefined, NOW)).toBe("pending");
    expect(
      conversationStatus(lead({ handoffState: "pending", canResumeAutomation: true }), undefined, NOW),
    ).toBe("open");
    expect(conversationStatus(lead({ status: "Human Handoff" }), undefined, NOW)).toBe("open");
  });

  it("treats opted out, closed and verified-booked leads as resolved", () => {
    expect(conversationStatus(lead({ optedOut: true }), undefined, NOW)).toBe("resolved");
    expect(conversationStatus(lead({ status: "Closed" }), undefined, NOW)).toBe("resolved");
    expect(conversationStatus(lead({ bookingState: "verified" }), undefined, NOW)).toBe("resolved");
  });

  it("honours a snooze until it expires, and wakes when the lead writes", () => {
    const until = new Date(NOW + 60 * 60_000).toISOString();
    const snoozedAt = iso(10);
    expect(conversationStatus(lead(), { snoozedUntil: until, snoozedAt }, NOW)).toBe("snoozed");
    expect(
      conversationStatus(lead(), { snoozedUntil: iso(1), snoozedAt: iso(30) }, NOW),
    ).toBe("pending");
    expect(
      conversationStatus(lead({ lastResponseAt: iso(2) }), { snoozedUntil: until, snoozedAt }, NOW),
    ).toBe("pending");
  });

  it("reopens a resolved conversation when a new inbound message arrives", () => {
    const resolvedAt = iso(20);
    expect(conversationStatus(lead(), { resolvedAt }, NOW)).toBe("resolved");
    expect(conversationStatus(lead({ lastResponseAt: iso(5) }), { resolvedAt }, NOW)).toBe("pending");
  });
});

describe("buildConversation", () => {
  it("derives unread, waiting and overdue from the lead timestamps", () => {
    const c = buildConversation(lead({ lastResponseAt: iso(45), lastContactedAt: iso(120) }), {
      webinars: [],
      slaMinutes: SLA,
      now: NOW,
    });
    expect(c.unread).toBe(true);
    expect(c.unanswered).toBe(true);
    expect(c.overdue).toBe(true);
    expect(c.lastDirection).toBe("in");
    expect(c.priority).toBe("high");
    expect(c.labels).toContain("Organic inbound");
    expect(c.labels).toContain("UK");
  });

  it("clears unread once the viewer has read past the last inbound message", () => {
    const c = buildConversation(lead({ lastResponseAt: iso(45) }), {
      webinars: [],
      overrides: { readAt: iso(10) },
      slaMinutes: SLA,
      now: NOW,
    });
    expect(c.unread).toBe(false);
  });

  it("prefers a local assignment over the lead record owner", () => {
    const fromRecord = buildConversation(lead({ ownerName: "Johnny" }), { webinars: [], slaMinutes: SLA, now: NOW });
    expect(fromRecord.assigneeName).toBe("Johnny");
    const local = buildConversation(lead({ ownerName: "Johnny" }), {
      webinars: [],
      overrides: { assigneeId: "u2", assigneeName: "Hannah" },
      slaMinutes: SLA,
      now: NOW,
    });
    expect(local.assigneeName).toBe("Hannah");
    const cleared = buildConversation(lead({ ownerName: "Johnny" }), {
      webinars: [],
      overrides: { assigneeId: null, assigneeName: null },
      slaMinutes: SLA,
      now: NOW,
    });
    expect(cleared.assigneeName).toBeNull();
  });
});

describe("list filtering", () => {
  const rows = [
    buildConversation(lead({ id: "a", name: "Mine Open", ownerName: "Hannah", handoffState: "pending", canResumeAutomation: true, lastResponseAt: iso(5) }), { webinars: [], slaMinutes: SLA, now: NOW }),
    buildConversation(lead({ id: "b", name: "Unassigned Joe", lastResponseAt: iso(90), lastContactedAt: iso(100) }), { webinars: [], slaMinutes: SLA, now: NOW }),
    buildConversation(lead({ id: "c", name: "Booked", ownerName: "Johnny", bookingState: "verified" }), { webinars: [], slaMinutes: SLA, now: NOW }),
  ];

  it("counts Mine / Unassigned / All over live conversations only", () => {
    expect(tabCounts(rows, "hannah")).toEqual({ mine: 1, unassigned: 1, all: 2 });
  });

  it("filters by tab, folder, status and search", () => {
    expect(filterConversations(rows, { tab: "mine", status: "all", folder: "all", viewerName: "Hannah" }).map((c) => c.id)).toEqual(["a"]);
    expect(filterConversations(rows, { tab: "all", status: "all", folder: "needs_person" }).map((c) => c.id)).toEqual(["a"]);
    expect(filterConversations(rows, { tab: "all", status: "all", folder: "overdue" }).map((c) => c.id)).toEqual(["b"]);
    expect(filterConversations(rows, { tab: "all", status: "resolved", folder: "all" }).map((c) => c.id)).toEqual(["c"]);
    expect(filterConversations(rows, { tab: "all", status: "all", folder: "all", search: "booked" }).map((c) => c.id)).toEqual(["c"]);
    expect(folderCounts(rows).booked).toBe(1);
    expect(folderCounts(rows).joe).toBe(1);
  });

  it("sorts by waiting longest with waiting conversations first", () => {
    const sorted = sortConversations(rows, "waiting").map((c) => c.id);
    expect(sorted.slice(0, 2)).toEqual(["b", "a"]);
  });
});

describe("timeline and notifications", () => {
  it("interleaves private notes with messages and inserts day separators", () => {
    const messages: WhatsAppThreadMessage[] = [
      { id: "m1", leadId: "lead-1", role: "lead", body: "Hi", at: "2026-12-14T10:00:00Z" },
      { id: "m2", leadId: "lead-1", role: "joe", body: "Hello", at: "2026-12-15T09:00:00Z" },
    ];
    const notes: PrivateNote[] = [
      { id: "n1", leadId: "lead-1", body: "Call back", at: "2026-12-14T11:00:00Z", author: "Hannah" },
    ];
    const rows = buildTimeline(messages, notes, (at) => at.slice(0, 10));
    expect(rows.map((r) => r.kind)).toEqual(["day", "message", "note", "day", "message"]);
  });

  it("derives handoff, overdue and assigned notifications with stable ids", () => {
    const c = buildConversation(
      lead({ ownerName: "Hannah", handoffState: "pending", canResumeAutomation: true, lastResponseAt: iso(60) }),
      { webinars: [], slaMinutes: SLA, now: NOW },
    );
    const first = deriveNotifications([c], { viewerName: "Hannah", readIds: new Set(), now: NOW });
    expect(first.map((n) => n.kind).sort()).toEqual(["assigned", "handoff", "overdue"]);
    const readIds = new Set(first.map((n) => n.id));
    const second = deriveNotifications([c], { viewerName: "Hannah", readIds, now: NOW + 60_000 });
    expect(second.every((n) => n.read)).toBe(true);
  });
});
