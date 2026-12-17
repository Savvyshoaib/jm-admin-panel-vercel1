import { describe, expect, it } from "vitest";
import type { WhatsAppLead } from "@/data/whatsappWorkerMock";
import {
  buildSearchDoc,
  matchesSearchText,
  parseSearch,
} from "@/lib/leadSearch";

function lead(partial: Partial<WhatsAppLead> = {}): WhatsAppLead {
  return {
    id: "l1",
    name: "Priya Patel",
    email: "priya.patel@example.com",
    phone: "+447700900456",
    market: "UK",
    budget: 400000,
    interest: "High",
    readiness: "Ready Now",
    status: "Link Sent",
    source: "Birmingham investor guide",
    assignedRep: "Ops Admin",
    conversationSummary: "Wants a tenanted two-bed in the Jewellery Quarter.",
    profileNotes: "",
    stage: "Booking - link sent",
    qualificationPct: 90,
    outreachNote: "",
    lastContactedAt: "2026-12-01T10:00:00Z",
    lastResponseAt: null,
    handoffRequested: false,
    whatsappConsent: true,
    optedOut: false,
    funding: "Cash",
    timeline: "",
    preferredLocations: ["Birmingham"],
    completeness: "complete",
    inbound: false,
    hasConflict: false,
    conflictReason: null,
    ownerStatus: "assigned",
    ownerName: "Ops Admin",
    bookingState: "link_sent",
    bookingEvidence: "Calendly link sent",
    handoffState: "none",
    canResumeAutomation: false,
    ...partial,
  };
}

const match = (l: WhatsAppLead, q: string, flags: string[] = []) =>
  matchesSearchText(buildSearchDoc(l, { flags }), q);

describe("lead search", () => {
  it("matches free text across name, email, source, notes and locations", () => {
    const l = lead();
    for (const q of ["priya", "example.com", "birmingham", "tenanted", "jewellery", "link sent"]) {
      expect(match(l, q), q).toBe(true);
    }
    expect(match(l, "dubai")).toBe(false);
  });

  it("requires every word to match", () => {
    expect(match(lead(), "priya birmingham")).toBe(true);
    expect(match(lead(), "priya dubai")).toBe(false);
  });

  it("supports quoted phrases", () => {
    expect(match(lead(), '"two-bed in the jewellery"')).toBe(true);
    expect(match(lead(), '"jewellery two-bed"')).toBe(false);
  });

  it("finds phone numbers whatever the formatting", () => {
    const l = lead();
    for (const q of ["07700 900456", "+44 7700 900456", "7700900456", "900456", "(0)7700-900-456".replace("(0)", "0")]) {
      expect(match(l, q), q).toBe(true);
    }
    expect(match(l, "07700 111111")).toBe(false);
  });

  it("narrows by field operators", () => {
    const l = lead();
    expect(match(l, "owner:ops")).toBe(true);
    expect(match(l, "owner:alex")).toBe(false);
    expect(match(l, "market:uk")).toBe(true);
    expect(match(l, "market:uae")).toBe(false);
    expect(match(l, 'status:"link sent"')).toBe(true);
    expect(match(l, "booking:link_sent")).toBe(true);
    expect(match(l, "location:birm")).toBe(true);
    expect(match(l, "phone:900456")).toBe(true);
    expect(match(l, "email:@example.com")).toBe(true);
  });

  it("treats owner:none as unowned", () => {
    expect(match(lead({ ownerName: null, assignedRep: "Unassigned" }), "owner:none")).toBe(true);
    expect(match(lead(), "owner:none")).toBe(false);
  });

  it("supports is: flags and negation", () => {
    expect(match(lead(), "is:overdue", ["overdue"])).toBe(true);
    expect(match(lead(), "is:overdue")).toBe(false);
    expect(match(lead(), "-is:booked")).toBe(true);
    expect(match(lead({ bookingState: "verified", status: "Verified Booked" }), "-is:booked")).toBe(false);
    expect(match(lead({ optedOut: true, status: "Opted Out" }), "is:optedout")).toBe(true);
    expect(match(lead({ ownerName: null }), "is:unassigned")).toBe(true);
    expect(match(lead(), "priya -owner:ops")).toBe(false);
  });

  it("treats unknown prefixes as plain text and ignores empty input", () => {
    expect(parseSearch("").empty).toBe(true);
    expect(parseSearch("   ").empty).toBe(true);
    const p = parseSearch("https://example.com");
    expect(p.ops).toHaveLength(0);
    expect(p.terms[0]?.value).toBe("https://example.com");
  });
});
