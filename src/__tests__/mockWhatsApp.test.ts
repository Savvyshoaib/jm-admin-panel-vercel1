import { beforeEach, describe, expect, it, vi } from "vitest";

// The test setup stubs VITE_USE_MOCK_DATA=false; force mock mode for this file
// so the exported whatsappApi functions take their mock branch.
vi.mock("@/services/mockFlags", () => ({
  USE_MOCK_DATA: true,
  USE_MOCK_INVENTORY: true,
}));

import { ApiError } from "@/lib/apiClient";
import { automationMode } from "@/lib/whatsappOps";
import {
  bookWhatsAppLead,
  fetchAllWhatsAppLeadMessages,
  fetchAllWhatsAppLeads,
  fetchKnowledgeDocuments,
  fetchWhatsAppChannelStatus,
  fetchWhatsAppLead,
  fetchWhatsAppLeadMessages,
  fetchWhatsAppLeadThread,
  fetchWhatsAppLeads,
  fetchWhatsAppOverview,
  fetchWhatsAppWebinarMatches,
  fetchWhatsAppWebinars,
  handoffWhatsAppLead,
  resumeWhatsAppLeadHandoff,
  sendWhatsAppLeadMessage,
} from "@/services/whatsappApi";
import { fetchAgents } from "@/services/usersApi";
import {
  MOCK_ADMIN_OWNER,
  resetMockWhatsApp,
  setMockWhatsAppLatency,
} from "@/services/mockWhatsApp";

const ACTIVE = "lead-sarah-jones";
const HANDOFF_RESUMABLE = "lead-elena-rossi";
const HANDOFF_LOCKED = "lead-marcus-webb";
const OPTED_OUT = "lead-tom-hughes";

beforeEach(() => {
  setMockWhatsAppLatency(0);
  resetMockWhatsApp();
});

describe("mock WhatsApp store", () => {
  it("seeds a lead for every inbox state", async () => {
    const { items, total } = await fetchWhatsAppLeads();
    expect(total).toBe(items.length);
    expect(items.length).toBeGreaterThanOrEqual(8);

    const byId = new Map(items.map((l) => [l.id, l]));
    expect(automationMode(byId.get(ACTIVE)!)).toBe("active");
    expect(automationMode(byId.get(HANDOFF_RESUMABLE)!)).toBe("human");
    expect(automationMode(byId.get(HANDOFF_LOCKED)!)).toBe("paused");
    expect(automationMode(byId.get(OPTED_OUT)!)).toBe("blocked");
    expect(items.some((l) => l.bookingState === "link_sent")).toBe(true);
    expect(items.some((l) => l.bookingState === "verified")).toBe(true);
    expect(items.some((l) => l.status === "Not Contacted")).toBe(true);
    expect(items.some((l) => l.market === "UAE")).toBe(true);
  });

  it("owns leads by seeded mock users so the admin has a Mine tab", async () => {
    const { items: leads } = await fetchWhatsAppLeads();
    const { items: agents } = await fetchAgents();
    const agentNames = new Set(agents.map((a) => a.name));
    const owners = leads
      .map((l) => l.ownerName)
      .filter((n): n is string => Boolean(n));
    expect(owners.length).toBeGreaterThan(0);
    for (const owner of owners) expect(agentNames.has(owner)).toBe(true);
    expect(leads.some((l) => l.ownerName === MOCK_ADMIN_OWNER)).toBe(true);
  });

  it("serves channel status, overview, webinars and knowledge docs", async () => {
    expect((await fetchWhatsAppChannelStatus()).connected).toBe(true);

    const overview = await fetchWhatsAppOverview();
    const { total } = await fetchWhatsAppLeads();
    expect(overview.totalLeads).toBe(total);
    expect(overview.handoffs).toBe(2);

    const { items: webinars } = await fetchWhatsAppWebinars();
    expect(webinars.length).toBeGreaterThanOrEqual(1);
    const uk = webinars[0]!;
    expect(uk.relevantLeadIds.length).toBeGreaterThan(0);
    const eligible = await fetchWhatsAppWebinarMatches(uk.id, { eligible: true });
    expect(eligible.items.every((l) => l.whatsappConsent && !l.optedOut)).toBe(true);
    const everyone = await fetchWhatsAppWebinarMatches(uk.id, { eligible: false });
    expect(everyone.total).toBe(uk.relevantLeadIds.length);

    const { items: docs } = await fetchKnowledgeDocuments();
    expect(docs.some((d) => d.status === "approved")).toBe(true);
  });

  it("sends a message and returns the thread shape", async () => {
    const before = await fetchWhatsAppLeadMessages(HANDOFF_RESUMABLE);
    const res = await sendWhatsAppLeadMessage(
      HANDOFF_RESUMABLE,
      { text: "  Hi Elena, I'll call you at 3pm.  ", sentBy: "Ops Admin" },
      "idem-1",
    );
    expect(res.message).toBe("Message sent.");
    expect(res.item).toMatchObject({
      leadId: HANDOFF_RESUMABLE,
      role: "joe",
      body: "Hi Elena, I'll call you at 3pm.",
      status: "sent",
    });
    expect(Number.isNaN(Date.parse(res.item!.at))).toBe(false);

    const after = await fetchWhatsAppLeadMessages(HANDOFF_RESUMABLE);
    expect(after.total).toBe(before.total + 1);
    expect(after.items.at(-1)?.id).toBe(res.item!.id);
    const { lead } = await fetchWhatsAppLead(HANDOFF_RESUMABLE);
    expect(lead?.lastContactedAt).toBe(res.item!.at);
  });

  it("rejects empty and opted-out sends", async () => {
    await expect(
      sendWhatsAppLeadMessage(ACTIVE, { text: "   ", sentBy: "x" }, "k"),
    ).rejects.toBeInstanceOf(ApiError);
    await expect(
      sendWhatsAppLeadMessage(OPTED_OUT, { text: "Hello", sentBy: "x" }, "k"),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("hands off then resumes automation", async () => {
    const handoff = await handoffWhatsAppLead(ACTIVE, "Wants a call");
    expect(handoff.lead).toMatchObject({
      id: ACTIVE,
      status: "Human Handoff",
      handoffRequested: true,
      handoffState: "pending",
      canResumeAutomation: true,
    });
    expect(automationMode(handoff.lead!)).toBe("human");

    const thread = await fetchWhatsAppLeadMessages(ACTIVE);
    expect(thread.items.at(-1)).toMatchObject({ role: "system" });
    expect(thread.items.at(-1)?.body).toContain("Wants a call");

    const resumed = await resumeWhatsAppLeadHandoff(ACTIVE);
    expect(resumed.message).toBe("Automation resumed.");
    expect(resumed.lead).toMatchObject({
      id: ACTIVE,
      status: "Active Conversation",
      handoffRequested: false,
      handoffState: "none",
      canResumeAutomation: false,
    });
    expect(automationMode(resumed.lead!)).toBe("active");
    // A fresh read reflects the mutation, not a stale copy.
    const { lead } = await fetchWhatsAppLead(ACTIVE);
    expect(lead?.status).toBe("Active Conversation");
  });

  it("refuses to resume a handoff that is not authorised", async () => {
    await expect(resumeWhatsAppLeadHandoff(HANDOFF_LOCKED)).rejects.toMatchObject({
      status: 403,
    });
    const { lead } = await fetchWhatsAppLead(HANDOFF_LOCKED);
    expect(lead?.status).toBe("Human Handoff");
  });

  it("records a booking once per reference", async () => {
    const input = { bookedAt: "2026-12-01T10:00:00Z", reference: "CAL-9001" };
    const first = await bookWhatsAppLead("lead-priya-patel", input);
    expect(first.recorded).toBe(true);
    expect(first.lead).toMatchObject({
      status: "Verified Booked",
      bookingState: "verified",
    });
    expect(first.lead?.bookingEvidence).toContain("CAL-9001");

    const again = await bookWhatsAppLead("lead-priya-patel", input);
    expect(again.recorded).toBe(false);
  });

  it("returns copies, so callers cannot mutate the store", async () => {
    const { items } = await fetchWhatsAppLeads();
    items[0]!.name = "Mutated";
    const { items: fresh } = await fetchWhatsAppLeads();
    expect(fresh[0]!.name).not.toBe("Mutated");
  });
});

describe("mock WhatsApp store at scale", () => {
  it("loads the whole pool across pages, not just the first 200", async () => {
    resetMockWhatsApp({ extraLeads: 650 });
    const first = await fetchWhatsAppLeads({ limit: 200, offset: 0 });
    expect(first.items).toHaveLength(200);
    expect(first.total).toBe(658);

    const pool = await fetchAllWhatsAppLeads();
    expect(pool.items).toHaveLength(658);
    expect(pool.total).toBe(658);
    expect(pool.truncated).toBe(false);
    expect(new Set(pool.items.map((l) => l.id)).size).toBe(658);
  });

  it("flags a truncated pool when the cap stops the walk", async () => {
    resetMockWhatsApp({ extraLeads: 650 });
    const pool = await fetchAllWhatsAppLeads({ max: 400 });
    expect(pool.items).toHaveLength(400);
    expect(pool.total).toBe(658);
    expect(pool.truncated).toBe(true);
  });

  it("generates deterministic data with unique phone numbers", async () => {
    resetMockWhatsApp({ extraLeads: 300 });
    const a = (await fetchAllWhatsAppLeads()).items.map((l) => `${l.id}|${l.name}|${l.status}`);
    resetMockWhatsApp({ extraLeads: 300 });
    const poolB = await fetchAllWhatsAppLeads();
    expect(poolB.items.map((l) => `${l.id}|${l.name}|${l.status}`)).toEqual(a);
    expect(new Set(poolB.items.map((l) => l.phone)).size).toBe(poolB.items.length);
  });

  it("opens a long thread with both ends, then loads full history on request", async () => {
    resetMockWhatsApp({ extraLeads: 100 });
    const { items: leads } = await fetchAllWhatsAppLeads();
    // Every 97th generated lead carries a 250-message thread.
    let target: string | null = null;
    for (const l of leads) {
      const t = await fetchWhatsAppLeadMessages(l.id, { limit: 1, offset: 0 });
      if (t.total === 250) {
        target = l.id;
        break;
      }
    }
    expect(target).not.toBeNull();

    const opened = await fetchWhatsAppLeadThread(target!);
    expect(opened.total).toBe(250);
    expect(opened.items).toHaveLength(200);
    const full = await fetchAllWhatsAppLeadMessages(target!);
    expect(full.items).toHaveLength(250);
    // Newest message is always present in the opened view.
    expect(opened.items.at(-1)?.id).toBe(full.items.at(-1)?.id);
  });
});
