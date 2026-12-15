import { describe, expect, it } from "vitest";
import type { WhatsAppLead, WhatsAppWebinar } from "@/data/whatsappWorkerMock";
import {
  attributionLabel,
  campaignLink,
  campaignReports,
  leadAttribution,
  leadOrigin,
  progressionStage,
} from "@/lib/whatsappCampaigns";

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
    status: "New",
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
    inbound: false,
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

function webinar(partial: Partial<WhatsAppWebinar> = {}): WhatsAppWebinar {
  return {
    id: "web-1",
    title: "Manchester off-plan briefing",
    market: "UK",
    scheduledAt: "2026-12-18T18:00:00Z",
    timezone: "Europe/London",
    status: "Active",
    outreachMode: "Manual",
    relevantLeadIds: ["lead-1"],
    engagement: {
      invited: 0,
      opened: 0,
      replied: 0,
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

describe("lead origin and campaign", () => {
  it("tags a lead on a webinar record as webinar and links that campaign", () => {
    const row = lead({ source: "Meta UK lead ads" });
    const events = [webinar()];
    expect(leadOrigin(row, events)).toBe("webinar");
    expect(campaignLink(row, events).label).toBe("Manchester off-plan briefing");
    expect(leadAttribution(row, events)).toBe("meta_to_webinar");
    expect(attributionLabel("meta_to_webinar")).toContain("Meta");
  });

  it("tags a named sheet source as outbound when no webinar matches", () => {
    const row = lead({ source: "December investor sheet", inbound: false });
    expect(leadOrigin(row, [])).toBe("outbound");
    expect(campaignLink(row, []).identifiable).toBe(true);
    expect(campaignLink(row, []).label).toBe("December investor sheet");
  });

  it("tags an inbound lead with no campaign as organic", () => {
    const row = lead({ inbound: true, source: "WhatsApp" });
    expect(leadOrigin(row, [])).toBe("organic_inbound");
    expect(campaignLink(row, []).identifiable).toBe(false);
  });

  it("does not call a Meta source a webinar until a session is linked", () => {
    const row = lead({ source: "Meta UK lead ads", inbound: true });
    expect(leadOrigin(row, [])).toBe("outbound");
    expect(leadAttribution(row, [])).toBe("meta_unlinked");
  });

  it("places a verified booking in Booked", () => {
    expect(progressionStage(lead({ status: "Link Sent", bookingState: "verified" })).id).toBe(
      "booked",
    );
  });

  it("rolls leads up by campaign", () => {
    const rows = campaignReports(
      [
        lead({ id: "lead-1", source: "Meta UK" }),
        lead({ id: "lead-2", source: "", inbound: true }),
      ],
      [webinar()],
    );
    const webinarRow = rows.find((row) => row.key === "webinar:web-1");
    expect(webinarRow?.leads).toHaveLength(1);
    expect(webinarRow?.metaToWebinar).toBe(1);
    expect(rows.some((row) => row.key === "unlinked")).toBe(true);
  });
});
