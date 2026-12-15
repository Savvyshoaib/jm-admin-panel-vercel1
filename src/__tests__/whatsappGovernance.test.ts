import { beforeEach, describe, expect, it } from "vitest";
import {
  buildConfigExport,
  diagnoseObservations,
  readExecutionLog,
  recordExecutionObservation,
  redactText,
} from "@/lib/whatsappGovernance";
import {
  DEFAULT_REVIEW_GUIDANCE,
  readGuidanceVersion,
  writeReviewGuidance,
} from "@/lib/whatsappWorkerConfig";

describe("configuration governance", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("redacts a name, an email, and a phone from a decision event", () => {
    expect(
      redactText("Thanks Amina Khan, email amina@example.com or +44 7700 900123.", [
        "Amina Khan",
      ]),
    ).toBe("Thanks [name], email [email] or [phone].");
  });

  it("versions a real guidance edit and ignores an unchanged save", () => {
    expect(readGuidanceVersion()).toBe(1);
    const same = writeReviewGuidance(DEFAULT_REVIEW_GUIDANCE, "agent@example.com");
    expect(same.changed).toBe(false);
    const edited = writeReviewGuidance(
      { ...DEFAULT_REVIEW_GUIDANCE, tone: "Short and specific." },
      "Jordan Lee",
    );
    expect(edited).toEqual({ changed: true, version: 2 });
  });

  it("records an observation once, without the customer message or a worker API trace", () => {
    recordExecutionObservation({
      leadId: "lead-1",
      messageId: "msg-9",
      messageAt: "2026-12-14T12:00:00Z",
      intent: "company_property",
      state: "active",
      decision: "Answer only from verified notes",
      keepAutomation: true,
      knowledgeRefs: [],
      response: "Thanks Amina, I will not guess. Email secret@example.com",
      redactNames: ["Amina"],
    });
    recordExecutionObservation({
      leadId: "lead-1",
      messageId: "msg-9",
      messageAt: "2026-12-14T12:00:00Z",
      intent: "company_property",
      state: "active",
      decision: "Answer only from verified notes",
      keepAutomation: true,
      knowledgeRefs: [],
      response: "Thanks Amina, I will not guess. Email secret@example.com",
      redactNames: ["Amina"],
    });
    const [row] = readExecutionLog();
    expect(readExecutionLog()).toHaveLength(1);
    expect(row?.response).toContain("[name]");
    expect(row?.response).toContain("[email]");
    expect(row?.apiCalls).toEqual([]);
    expect(JSON.stringify(row)).not.toContain("What is the price");
    expect(row?.ruleIds).toContain("scenario:company_property@admin-review-2026-12-14");
  });

  it("exports admin rules and leaves the worker effective config for Razvan", () => {
    recordExecutionObservation({
      leadId: "lead-1",
      messageId: "msg-9",
      messageAt: "2026-12-14T12:00:00Z",
      intent: "company_property",
      state: "active",
      decision: "Answer only from verified notes",
      keepAutomation: true,
      knowledgeRefs: ["Note A", "Note B"],
      response: null,
    });
    const payload = buildConfigExport({
      documents: [{ id: "company-information", title: "Company information", status: "approved" }],
    });
    expect(payload.workerEffective.prompts).toBeNull();
    expect(payload.workerEffective.configurationVersions).toBeNull();
    expect(payload.workerEffective.owner).toBe("Razvan");
    expect(payload.forApproval.status).toContain("Jake has not confirmed");
    expect(payload.knowledgeIndex).toEqual([
      { id: "company-information", title: "Company information", status: "approved" },
    ]);
    const kinds = diagnoseObservations(readExecutionLog()).map((finding) => finding.kind);
    expect(kinds).toContain("api_unobserved");
    expect(kinds).toContain("conflict");
    expect(JSON.stringify(payload)).not.toContain("sk-");
  });
});
