import { describe, expect, it } from "vitest";
import type { WhatsAppLead } from "@/data/whatsappWorkerMock";
import type { InternalUser } from "@/models";
import { buildConversation } from "@/lib/inboxModel";
import {
  agentWorkload,
  attentionFeed,
  overviewCounters,
  presenceCounts,
} from "@/lib/overviewModel";

const NOW = new Date("2026-12-15T12:00:00Z").getTime();
const iso = (minutesAgo: number) => new Date(NOW - minutesAgo * 60_000).toISOString();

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

function user(partial: Partial<InternalUser>): InternalUser {
  return {
    id: "u",
    name: "User",
    email: "u@josephmews.com",
    role: "agent",
    status: "active",
    assignedInvestorIds: [],
    lastLoginAt: null,
    invitationStatus: null,
    createdAt: iso(10_000),
    ...partial,
  } as InternalUser;
}

const conv = (l: WhatsAppLead) => buildConversation(l, { webinars: [], slaMinutes: 30, now: NOW });

const rows = [
  conv(lead({ id: "a", name: "Open Hannah", ownerName: "Hannah Price", handoffState: "pending", canResumeAutomation: true, lastResponseAt: iso(5) })),
  conv(lead({ id: "b", name: "Joe overdue", lastResponseAt: iso(90), lastContactedAt: iso(100) })),
  conv(lead({ id: "c", name: "Joe fine", lastResponseAt: iso(5), lastContactedAt: iso(10), ownerName: "Johnny Mews" })),
  conv(lead({ id: "d", name: "Booked", ownerName: "Johnny Mews", bookingState: "verified" })),
  conv(lead({ id: "e", name: "Out", optedOut: true })),
];

describe("overviewCounters", () => {
  it("splits live chats by owner and flags unattended, overdue and unassigned", () => {
    expect(overviewCounters(rows)).toEqual({
      open: 1,
      pending: 2,
      unattended: 3,
      overdue: 1,
      unassigned: 1,
      snoozed: 0,
      resolved: 2,
      booked: 1,
    });
  });
});

describe("agentWorkload", () => {
  const agents = [
    user({ id: "u-h", name: "Hannah Price", email: "h@josephmews.com" }),
    user({ id: "u-j", name: "Johnny Mews", email: "j@josephmews.com", status: "invited" }),
    user({ id: "u-z", name: "Zed Idle", status: "inactive" }),
  ];

  it("counts each consultant's live chats by name and orders busiest first", () => {
    const board = agentWorkload(rows, agents, "Johnny Mews");
    expect(board.map((r) => r.name)).toEqual(["Hannah Price", "Johnny Mews", "Zed Idle"]);
    expect(board[0]).toMatchObject({ open: 1, unattended: 1, overdue: 0, joe: 0, isViewer: false });
    expect(board[1]).toMatchObject({ open: 0, unattended: 1, joe: 1, isViewer: true, presence: "invited" });
    expect(presenceCounts(board)).toEqual({ available: 1, invited: 1, offline: 1 });
  });
});

describe("attentionFeed", () => {
  it("lists handoffs before overdue replies and leaves Joe's in-SLA chats out", () => {
    const feed = attentionFeed(rows);
    expect(feed.map((r) => [r.conversation.id, r.reason])).toEqual([
      ["a", "handoff"],
      ["b", "overdue"],
    ]);
  });
});
