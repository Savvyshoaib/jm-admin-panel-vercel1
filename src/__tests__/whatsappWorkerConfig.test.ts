import { beforeEach, describe, expect, it } from "vitest";
import type { KnowledgeDocument } from "@/data/whatsappWorkerMock";
import {
  addWorkerNote,
  citeKnowledge,
  knowledgePackCoverage,
  readWorkerNotes,
  setWorkerNoteStatus,
  WORKER_COMPONENTS,
} from "@/lib/whatsappWorkerConfig";

function doc(partial: Partial<KnowledgeDocument>): KnowledgeDocument {
  return {
    id: "note",
    title: "Note",
    source: "upload",
    status: "approved",
    uploadedAt: "",
    uploadedBy: "API",
    sizeLabel: "1 KB",
    failureReason: null,
    progress: null,
    ...partial,
  };
}

describe("citeKnowledge", () => {
  it("prefers a matching upload over a matching development sync", () => {
    const cited = citeKnowledge("Manchester waterfront completion", [
      doc({
        id: "jm-development-manchester",
        title: "Manchester waterfront homes",
        source: "cms",
      }),
      doc({ id: "brochure-manchester", title: "Manchester waterfront brochure" }),
    ]);
    expect(cited.rank).toBe("upload");
    expect(cited.conflict).toBe(false);
    expect(cited.titles).toEqual(["Manchester waterfront brochure"]);
  });

  it("uses the development record when no upload matches", () => {
    const cited = citeKnowledge("Manchester waterfront completion", [
      doc({
        id: "jm-development-manchester",
        title: "Manchester waterfront homes",
        source: "cms",
      }),
    ]);
    expect(cited.rank).toBe("development");
    expect(cited.titles).toEqual(["Manchester waterfront homes"]);
  });

  it("ignores processing notes and unmatched titles", () => {
    const cited = citeKnowledge("Manchester waterfront", [
      doc({ id: "draft", title: "Manchester waterfront", status: "processing" }),
      doc({ id: "london", title: "London docklands" }),
    ]);
    expect(cited.rank).toBe("none");
    expect(cited.titles).toEqual([]);
  });
});

describe("knowledge packs", () => {
  it("counts approved company, brochure, and property records", () => {
    const coverage = knowledgePackCoverage([
      doc({ id: "company-information", title: "Company information" }),
      doc({ id: "approved-brochures", title: "Spring brochure", status: "processing" }),
      doc({ id: "jm-development-1", title: "Scheme A", source: "cms" }),
    ]);
    expect(coverage.map((row) => row.count)).toEqual([1, 0, 1]);
  });
});

describe("worker notes", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("keeps an outcome note open until someone marks it applied", () => {
    const note = addWorkerNote({
      leadId: "lead-1",
      leadName: "Amina Khan",
      scenario: "Answer from verified notes",
      observation: "The brochure and the sync disagreed.",
      change: "Keep the brochure as the price source.",
    });
    expect(readWorkerNotes()[0]?.status).toBe("open");
    setWorkerNoteStatus(note.id, "applied");
    expect(readWorkerNotes()[0]?.status).toBe("applied");
  });
});

describe("worker components", () => {
  it("names Pulse and the direct Qiko client as not production-ready", () => {
    const pending = WORKER_COMPONENTS.filter(
      (row) => row.readiness === "Not production-ready",
    ).map((row) => row.name);
    expect(pending).toContain("Pulse");
    expect(pending).toContain("Direct Qiko worker API");
    expect(pending).toContain("Worker prompt and guardrail editor");
  });
});
