import { describe, expect, it } from "vitest";
import type {
  KnowledgeDocument,
  WhatsAppLead,
  WhatsAppWebinar,
} from "@/data/whatsappWorkerMock";
import {
  classifyMessage,
  isRentalEnquiry,
  readConversation,
} from "@/lib/whatsappIntelligence";

function lead(partial: Partial<WhatsAppLead> = {}): WhatsAppLead {
  return {
    id: "lead-1",
    name: "Amina Khan",
    email: "amina@example.com",
    phone: "+447700900123",
    market: "UK",
    budget: 250000,
    interest: "High",
    readiness: "Ready Now",
    status: "Active Conversation",
    source: "Web",
    assignedRep: "Jordan Lee",
    conversationSummary: "",
    profileNotes: "",
    stage: "Lead",
    qualificationPct: 40,
    outreachNote: "",
    lastContactedAt: null,
    lastResponseAt: new Date().toISOString(),
    handoffRequested: false,
    whatsappConsent: true,
    optedOut: false,
    funding: "Cash",
    timeline: "This year",
    preferredLocations: ["Manchester"],
    completeness: "partial",
    inbound: true,
    hasConflict: false,
    conflictReason: null,
    ownerStatus: "assigned",
    ownerName: "Jordan Lee",
    bookingState: "none",
    bookingEvidence: null,
    handoffState: "none",
    canResumeAutomation: false,
    ...partial,
  };
}

function webinar(partial: Partial<WhatsAppWebinar> = {}): WhatsAppWebinar {
  return {
    id: "web-1",
    title: "Manchester off-plan briefing",
    market: "UK",
    scheduledAt: "2026-12-18T18:00:00Z",
    timezone: "Europe/London",
    status: "Active",
    outreachMode: "Automatic",
    relevantLeadIds: ["lead-1"],
    engagement: {
      invited: 1,
      opened: 1,
      replied: 1,
      registered: 1,
      attended: 0,
    },
    audience: {
      total: 1,
      matching: 1,
      whatsappEligible: 1,
      excludedNoConsent: 0,
      optedOut: 0,
      finalAudience: 1,
    },
    suggestedCriteria: [],
    description: "",
    ...partial,
  };
}

const doc: KnowledgeDocument = {
  id: "manchester-brief",
  title: "Manchester waterfront",
  source: "upload",
  status: "approved",
  uploadedAt: "",
  uploadedBy: "API",
  sizeLabel: "1 KB",
  failureReason: null,
  progress: null,
};

describe("classifyMessage", () => {
  it("keeps rental yield on the purchase path", () => {
    expect(isRentalEnquiry("What is the rental yield?")).toBe(false);
    expect(classifyMessage("What is the rental yield?")).toBe("investment_sale");
  });

  it("treats a lettings request as a rental", () => {
    expect(classifyMessage("Do you have anything to rent in Manchester?")).toBe(
      "rental",
    );
  });

  it("does not treat an open question as a handoff", () => {
    expect(classifyMessage("Can you explain how reservation works?")).toBe(
      "open_ended",
    );
  });
});

describe("readConversation", () => {
  it("names the webinar on the lead instead of a generic confirmation", () => {
    const insight = readConversation({
      lead: lead(),
      messages: [
        {
          id: "m1",
          leadId: "lead-1",
          role: "lead",
          body: "Did my webinar registration go through?",
          at: "2026-12-14T12:00:00Z",
        },
      ],
      documents: [],
      webinars: [webinar()],
      slaMinutes: 30,
    });
    expect(insight.scenario).toBe("webinar");
    expect(insight.reply).toContain("Manchester off-plan briefing");
    expect(insight.reply?.toLowerCase()).not.toContain("you're all set");
    expect(insight.keepAutomation).toBe(true);
  });

  it("refuses a generic webinar confirmation when none is on the lead", () => {
    const insight = readConversation({
      lead: lead(),
      messages: [
        {
          id: "m1",
          leadId: "lead-1",
          role: "lead",
          body: "Please confirm my webinar registration",
          at: "2026-12-14T12:00:00Z",
        },
      ],
      documents: [],
      webinars: [],
      slaMinutes: 30,
    });
    expect(insight.reply).toContain("won't confirm");
  });

  it("acknowledges a cancellation without saying it is done", () => {
    const insight = readConversation({
      lead: lead({ bookingState: "verified" }),
      messages: [
        {
          id: "m1",
          leadId: "lead-1",
          role: "lead",
          body: "Please cancel my place",
          at: "2026-12-14T12:00:00Z",
        },
      ],
      documents: [],
      webinars: [],
      slaMinutes: 30,
    });
    expect(insight.scenario).toBe("cancellation");
    expect(insight.reply).toContain("not cancelled yet");
    expect(insight.reply).toContain("Jordan Lee");
    expect(insight.ownerTask).toContain("Do not mark it done");
    expect(insight.keepAutomation).toBe(true);
  });

  it("answers a property question from verified notes and does not hand off", () => {
    const insight = readConversation({
      lead: lead(),
      messages: [
        {
          id: "m1",
          leadId: "lead-1",
          role: "lead",
          body: "Tell me about the Manchester waterfront development",
          at: "2026-12-14T12:00:00Z",
        },
      ],
      documents: [doc],
      webinars: [],
      slaMinutes: 30,
    });
    expect(insight.scenario).toBe("company_property");
    expect(insight.keepAutomation).toBe(true);
    expect(insight.knowledgeRefs).toContain("Manchester waterfront");
    expect(insight.reply).toContain("won't quote");
  });

  it("does not cite an approved note whose title does not match", () => {
    const insight = readConversation({
      lead: lead(),
      messages: [
        {
          id: "m1",
          leadId: "lead-1",
          role: "lead",
          body: "Tell me about the Manchester waterfront development",
          at: "2026-12-14T12:00:00Z",
        },
      ],
      documents: [{ ...doc, id: "london-pack", title: "London docklands" }],
      webinars: [],
      slaMinutes: 30,
    });
    expect(insight.knowledgeRefs).toEqual([]);
    expect(insight.reply).toContain("won't guess");
  });

  it("refuses to choose when two approved notes match", () => {
    const insight = readConversation({
      lead: lead(),
      messages: [
        {
          id: "m1",
          leadId: "lead-1",
          role: "lead",
          body: "Tell me about the Manchester waterfront development",
          at: "2026-12-14T12:00:00Z",
        },
      ],
      documents: [
        doc,
        { ...doc, id: "manchester-prices", title: "Manchester waterfront prices" },
      ],
      webinars: [],
      slaMinutes: 30,
    });
    expect(insight.knowledgeRefs).toHaveLength(2);
    expect(insight.reply).toContain("won't choose");
    expect(insight.ownerTask).toContain("Resolve the conflict");
    expect(insight.keepAutomation).toBe(true);
  });

  it("offers a consultation once qualification is complete", () => {
    const insight = readConversation({
      lead: lead(),
      messages: [
        {
          id: "m1",
          leadId: "lead-1",
          role: "lead",
          body: "I want to buy an investment",
          at: "2026-12-14T12:00:00Z",
        },
      ],
      documents: [],
      webinars: [],
      slaMinutes: 30,
    });
    expect(insight.scenario).toBe("investment_sale");
    expect(insight.reply).toContain("won't invent a time");
    expect(insight.keepAutomation).toBe(true);
  });

  it("says a late reply is still Joe when automation has not been paused", () => {
    const insight = readConversation({
      lead: lead({
        lastResponseAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
        lastContactedAt: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(),
      }),
      messages: [
        {
          id: "m1",
          leadId: "lead-1",
          role: "lead",
          body: "Hello?",
          at: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
        },
      ],
      documents: [],
      webinars: [],
      slaMinutes: 30,
      channelConnected: true,
    });
    expect(insight.delayHeadline).toContain("Joe is still on");
    expect(insight.delayDetail).toContain("has not been paused");
  });
});
