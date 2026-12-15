import { useEffect, useState } from "react";
import type { KnowledgeDocument } from "@/data/whatsappWorkerMock";

/** Reply-review copy. Saving it does not change Joe's automatic prompt. */
export type ReviewGuidance = {
  opener: string;
  budgetAsk: string;
  marketAsk: string;
  timelineAsk: string;
  fundingAsk: string;
  meetingOffer: string;
  tone: string;
};

export const DEFAULT_REVIEW_GUIDANCE: ReviewGuidance = {
  opener:
    "Hi {name}, this is Joe at Joseph Mews. Ask me about a purchase, a development, or a webinar you registered for — you don't have to start with budget.",
  budgetAsk: "What budget range are you working to?",
  marketAsk: "Are you looking at the UK, the UAE, or both?",
  timelineAsk: "When are you hoping to buy?",
  fundingAsk: "Are you buying with cash, a mortgage, or a mix?",
  meetingOffer:
    "Budget, market, timeline, and funding are on the record. I can ask the owner to set a consultation — I won't invent a time.",
  tone: "Plain, specific, and short. No invented prices, yields, or dates.",
};

const GUIDANCE_KEY = "jm.wa.reviewGuidance";
const GUIDANCE_EVENT = "jm-wa-review-guidance";
const NOTES_KEY = "jm.wa.workerNotes";
const NOTES_EVENT = "jm-wa-worker-notes";

export type RuleLocation = {
  id: string;
  label: string;
  where: string;
  detail: string;
  /** True when an authorised operator can change it in this admin. */
  editableHere: boolean;
};

export const RULE_LOCATIONS: RuleLocation[] = [
  {
    id: "qualification",
    label: "Qualification",
    where: "Rules & Guardrails tab",
    detail:
      "The budget, market, timeline, and funding questions a person sees before sending a reply. Joe's automatic qualification on the worker is not a setting in this admin.",
    editableHere: true,
  },
  {
    id: "meeting",
    label: "Meeting trigger",
    where: "Rules & Guardrails tab",
    detail:
      "When those four answers are already on the lead, the suggested reply offers a consultation and does not invent a slot. Recording the booking stays on the lead.",
    editableHere: true,
  },
  {
    id: "tone",
    label: "Tone",
    where: "Rules & Guardrails tab",
    detail:
      "Shown beside the suggested reply so the reviewer can match it. It does not rewrite messages Joe sends on his own.",
    editableHere: true,
  },
  {
    id: "flows",
    label: "Conversation flows",
    where: "Fixed scenarios in this admin",
    detail:
      "Open questions, a purchase kept apart from a rental, the named webinar, a cancellation that is only acknowledged, and the cases that need a person. Change requests go into outcome notes until Pulse is connected.",
    editableHere: false,
  },
  {
    id: "facts",
    label: "Facts Joe may quote",
    where: "Knowledge base",
    detail:
      "Approved brochures, company information, and property data. Saving a document writes it to the knowledge service. No backend deploy is required.",
    editableHere: true,
  },
  {
    id: "guardrails",
    label: "Guardrails",
    where: "Fixed for review, and on the worker",
    detail:
      "Do not invent a price, yield, or date. Do not say a cancellation is complete. Do not confirm a webinar that is not on the lead. Do not message an opt-out. Changing the worker prompt still needs the worker team.",
    editableHere: false,
  },
];

export type WorkerComponent = {
  name: string;
  reused: string;
  readiness: "Live" | "Not production-ready";
  integration: string;
};

export const WORKER_COMPONENTS: WorkerComponent[] = [
  {
    name: "Leads, messages, handoff, and booking",
    reused: "jm-backend /admin/qiko/whatsapp",
    readiness: "Live",
    integration: "Integrated in this admin.",
  },
  {
    name: "Knowledge documents and development sync",
    reused: "jm-backend /admin/qiko/knowledge",
    readiness: "Live",
    integration: "Integrated. An authorised operator can add and remove documents.",
  },
  {
    name: "Interakt",
    reused: "WhatsApp channel status",
    readiness: "Live",
    integration: "Integrated as the channel. Joe is the conversation on top of it.",
  },
  {
    name: "Review guidance and outcome notes",
    reused: "This admin",
    readiness: "Live",
    integration:
      "Integrated for people reviewing a reply. Joe's automatic prompt stays on the worker.",
  },
  {
    name: "Direct Qiko worker API",
    reused: "Client exists (X-Api-Key). No screen calls it.",
    readiness: "Not production-ready",
    integration: "No date in this product. These screens stay on jm-backend.",
  },
  {
    name: "Pulse",
    reused: "Not connected",
    readiness: "Not production-ready",
    integration:
      "No date in this product. Outcome notes are the manual loop until Pulse is connected.",
  },
  {
    name: "Worker prompt and guardrail editor",
    reused: "No config API in this admin",
    readiness: "Not production-ready",
    integration:
      "No date in this product. Facts change in the knowledge base now. Prompt changes still go to the worker team.",
  },
];

export const KNOWLEDGE_PRECEDENCE: { rank: number; source: string; use: string }[] =
  [
    {
      rank: 1,
      source: "Approved upload whose title matches the question",
      use: "Cite that note. A single match is the source.",
    },
    {
      rank: 2,
      source: "Approved development sync (jm-development-*) that matches",
      use: "Use only when no matching upload exists.",
    },
    {
      rank: 3,
      source: "The lead and webinar record",
      use: "Who the person is, and which session they registered for. Not a property fact.",
    },
    {
      rank: 4,
      source: "Processing, failed, or unmatched notes",
      use: "Do not quote them.",
    },
  ];

export const KNOWLEDGE_CONFLICT =
  "If two approved notes at the same rank match, cite both and do not choose a price, yield, or date. The document list does not include the file body, so this admin cannot tell which sentence is newer.";

export type KnowledgePack = {
  id: string;
  label: string;
  hint: string;
};

export const KNOWLEDGE_PACKS: KnowledgePack[] = [
  {
    id: "company-information",
    label: "Company information",
    hint: "Who Joseph Mews is, what it sells, and what it does not do.",
  },
  {
    id: "approved-brochures",
    label: "Approved brochures",
    hint: "Current brochure text. Include a price or yield only when the brochure states it.",
  },
  {
    id: "property-data",
    label: "Property data",
    hint: "Sync developments writes jm-development-* records. Upload a pack only for facts that sync does not carry.",
  },
];

export function isSyncedDevelopment(doc: KnowledgeDocument): boolean {
  return doc.id.startsWith("jm-development-") || doc.source === "cms";
}

function titleWords(title: string): string[] {
  return title
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 3);
}

function matchesQuestion(title: string, text: string): boolean {
  const haystack = text.toLowerCase();
  return titleWords(title).some((word) => haystack.includes(word));
}

export type KnowledgeCite = {
  titles: string[];
  rank: "upload" | "development" | "none";
  conflict: boolean;
};

export function citeKnowledge(
  text: string,
  documents: KnowledgeDocument[],
): KnowledgeCite {
  const approved = documents.filter(
    (doc) => doc.status === "approved" && doc.title.trim(),
  );
  const matched = approved.filter((doc) => matchesQuestion(doc.title, text));
  const uploads = matched.filter((doc) => !isSyncedDevelopment(doc));
  const developments = matched.filter((doc) => isSyncedDevelopment(doc));
  const chosen = uploads.length ? uploads : developments;
  return {
    titles: chosen.slice(0, 3).map((doc) => doc.title),
    rank: uploads.length ? "upload" : developments.length ? "development" : "none",
    conflict: chosen.length > 1,
  };
}

export function knowledgePackCoverage(
  documents: KnowledgeDocument[],
): { pack: KnowledgePack; count: number }[] {
  return KNOWLEDGE_PACKS.map((pack) => ({
    pack,
    count: documents.filter((doc) => doc.status === "approved" && packMatches(pack, doc))
      .length,
  }));
}

function packMatches(pack: KnowledgePack, doc: KnowledgeDocument): boolean {
  const id = doc.id.toLowerCase();
  const title = doc.title.toLowerCase();
  if (pack.id === "company-information") {
    return /company|about|who-we/.test(id) || /company|about joseph/.test(title);
  }
  if (pack.id === "approved-brochures") {
    return id.includes("brochure") || title.includes("brochure");
  }
  return (
    isSyncedDevelopment(doc) ||
    id.includes("property") ||
    title.includes("property") ||
    id.startsWith("jm-development-")
  );
}

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function readReviewGuidance(): ReviewGuidance {
  const parsed = readJson<Partial<ReviewGuidance>>(GUIDANCE_KEY);
  if (!parsed) return { ...DEFAULT_REVIEW_GUIDANCE };
  const next = { ...DEFAULT_REVIEW_GUIDANCE };
  (Object.keys(DEFAULT_REVIEW_GUIDANCE) as (keyof ReviewGuidance)[]).forEach(
    (key) => {
      const value = parsed[key];
      if (typeof value === "string" && value.trim()) next[key] = value.trim();
    },
  );
  return next;
}

const VERSION_KEY = "jm.wa.reviewGuidanceVersion";
const HISTORY_KEY = "jm.wa.reviewGuidanceHistory";
const HISTORY_EVENT = "jm-wa-review-history";

export type GuidanceRevision = {
  version: number;
  at: string;
  actor: string;
  fields: { field: keyof ReviewGuidance; before: string; after: string }[];
};

export function readGuidanceVersion(): number {
  try {
    const value = Number(localStorage.getItem(VERSION_KEY));
    return Number.isInteger(value) && value >= 1 ? value : 1;
  } catch {
    return 1;
  }
}

export function readGuidanceHistory(): GuidanceRevision[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as GuidanceRevision[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (row) =>
        row &&
        Number.isInteger(row.version) &&
        typeof row.at === "string" &&
        typeof row.actor === "string" &&
        Array.isArray(row.fields),
    );
  } catch {
    return [];
  }
}

export function writeReviewGuidance(
  guidance: ReviewGuidance,
  actor = "Operator",
): { changed: boolean; version: number } {
  const next = { ...DEFAULT_REVIEW_GUIDANCE };
  (Object.keys(DEFAULT_REVIEW_GUIDANCE) as (keyof ReviewGuidance)[]).forEach(
    (key) => {
      const value = guidance[key]?.trim();
      next[key] = value || DEFAULT_REVIEW_GUIDANCE[key];
    },
  );
  const previous = readReviewGuidance();
  const fields = (Object.keys(DEFAULT_REVIEW_GUIDANCE) as (keyof ReviewGuidance)[])
    .filter((key) => previous[key] !== next[key])
    .map((key) => ({ field: key, before: previous[key], after: next[key] }));
  const version = readGuidanceVersion();
  if (fields.length === 0) return { changed: false, version };
  const revision: GuidanceRevision = {
    version: version + 1,
    at: new Date().toISOString(),
    actor: actor.includes("@") ? "Operator" : actor.trim().slice(0, 80) || "Operator",
    fields,
  };
  try {
    localStorage.setItem(GUIDANCE_KEY, JSON.stringify(next));
    localStorage.setItem(VERSION_KEY, String(revision.version));
    localStorage.setItem(
      HISTORY_KEY,
      JSON.stringify([revision, ...readGuidanceHistory()].slice(0, 40)),
    );
  } catch {
    /* ignore quota */
  }
  window.dispatchEvent(new Event(GUIDANCE_EVENT));
  window.dispatchEvent(new Event(HISTORY_EVENT));
  return { changed: true, version: revision.version };
}

export function useGuidanceHistory(): GuidanceRevision[] {
  const [history, setHistory] = useState(readGuidanceHistory);
  useEffect(() => {
    const sync = () => setHistory(readGuidanceHistory());
    window.addEventListener(HISTORY_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(HISTORY_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return history;
}

export function useReviewGuidance(): [
  ReviewGuidance,
  (guidance: ReviewGuidance, actor?: string) => { changed: boolean; version: number },
] {
  const [guidance, setGuidance] = useState(readReviewGuidance);
  useEffect(() => {
    const sync = () => setGuidance(readReviewGuidance());
    window.addEventListener(GUIDANCE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(GUIDANCE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return [guidance, writeReviewGuidance];
}

export function fillReviewName(template: string, name: string): string {
  return template.replaceAll("{name}", name);
}

export type WorkerNote = {
  id: string;
  at: string;
  leadId: string;
  leadName: string;
  scenario: string;
  observation: string;
  change: string;
  status: "open" | "applied";
};

export function readWorkerNotes(): WorkerNote[] {
  const parsed = readJson<WorkerNote[]>(NOTES_KEY);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (note) =>
      note &&
      typeof note.id === "string" &&
      typeof note.change === "string" &&
      (note.status === "open" || note.status === "applied"),
  );
}

function writeWorkerNotes(notes: WorkerNote[]): void {
  try {
    localStorage.setItem(NOTES_KEY, JSON.stringify(notes.slice(0, 50)));
  } catch {
    /* ignore quota */
  }
  window.dispatchEvent(new Event(NOTES_EVENT));
}

export function addWorkerNote(input: {
  leadId: string;
  leadName: string;
  scenario: string;
  observation: string;
  change: string;
}): WorkerNote {
  const note: WorkerNote = {
    id: `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    at: new Date().toISOString(),
    leadId: input.leadId,
    leadName: input.leadName,
    scenario: input.scenario,
    observation: input.observation,
    change: input.change.trim(),
    status: "open",
  };
  writeWorkerNotes([note, ...readWorkerNotes()]);
  return note;
}

export function setWorkerNoteStatus(
  id: string,
  status: WorkerNote["status"],
): void {
  writeWorkerNotes(
    readWorkerNotes().map((note) => (note.id === id ? { ...note, status } : note)),
  );
}

export function useWorkerNotes(): WorkerNote[] {
  const [notes, setNotes] = useState(readWorkerNotes);
  useEffect(() => {
    const sync = () => setNotes(readWorkerNotes());
    window.addEventListener(NOTES_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(NOTES_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return notes;
}
