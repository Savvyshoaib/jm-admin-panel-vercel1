import { useEffect, useState } from "react";
import { JOE_SCENARIOS, type ScenarioId } from "@/lib/whatsappIntelligence";
import {
  KNOWLEDGE_CONFLICT,
  KNOWLEDGE_PRECEDENCE,
  readGuidanceHistory,
  readGuidanceVersion,
  readReviewGuidance,
} from "@/lib/whatsappWorkerConfig";

/** Ruleset this admin can show. It is not the worker's effective config version. */
export const ADMIN_RULESET = "admin-review-2026-12-14";

export const APPROVAL = {
  status: "Proposed. Jake has not confirmed placement, permissions, or change history.",
  placement: "Worker, Rules & Guardrails tab",
  view: "Viewer, agent, and super admin can open Worker and read the rules.",
  edit: "Agent and super admin can edit review guidance. Scenarios and guardrails stay fixed. Joe's worker prompt is not editable here.",
  history:
    "Each saved change to review guidance appends a version in this browser, with the operator's name and no email address. It is not a server audit log.",
} as const;

export const GUARDRAILS: { id: string; version: string; rule: string }[] = [
  {
    id: "no-invented-figures",
    version: ADMIN_RULESET,
    rule: "Do not invent a price, yield, or completion date.",
  },
  {
    id: "cancel-not-complete",
    version: ADMIN_RULESET,
    rule: "A cancellation request is acknowledged. It is not marked done.",
  },
  {
    id: "webinar-must-match",
    version: ADMIN_RULESET,
    rule: "Name the webinar on the lead. Do not confirm a session that is missing or ambiguous.",
  },
  {
    id: "no-message-opt-out",
    version: ADMIN_RULESET,
    rule: "Do not message a lead who opted out.",
  },
  {
    id: "no-rental-offer",
    version: ADMIN_RULESET,
    rule: "A lettings request is not offered a tenancy. Rental yield stays on the purchase path.",
  },
  {
    id: "knowledge-conflict-no-choice",
    version: ADMIN_RULESET,
    rule: "Two matching approved notes are both cited. No figure is chosen between them.",
  },
];

export type ExecutionObservation = {
  id: string;
  at: string;
  leadId: string;
  messageId: string | null;
  messageAt: string | null;
  intent: ScenarioId;
  state: string;
  decision: string;
  guidanceVersion: number;
  ruleIds: string[];
  knowledgeRefs: string[];
  handoffReason: string | null;
  response: string | null;
  apiCalls: [];
  source: "admin-review";
};

export type FindingKind =
  | "retrieval"
  | "conflict"
  | "handoff"
  | "version_drift"
  | "missing_rule"
  | "api_unobserved";

export type Finding = {
  kind: FindingKind;
  leadId: string | null;
  messageId: string | null;
  at: string | null;
  detail: string;
};

const LOG_KEY = "jm.wa.executionLog";
const LOG_EVENT = "jm-wa-execution-log";

export function redactText(value: string, names: string[] = []): string {
  let next = value;
  const unique = [...new Set(names.map((name) => name.trim()).filter((name) => name.length > 2))];
  unique.sort((a, b) => b.length - a.length);
  for (const name of unique) {
    next = next.split(name).join("[name]");
  }
  next = next.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]");
  next = next.replace(/\+?\d[\d\s()-]{7,}\d/g, "[phone]");
  return next;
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

export function readExecutionLog(): ExecutionObservation[] {
  const parsed = readJson<ExecutionObservation[]>(LOG_KEY);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (row) =>
      row &&
      typeof row.leadId === "string" &&
      typeof row.intent === "string" &&
      row.source === "admin-review" &&
      Array.isArray(row.apiCalls),
  );
}

function observationKey(row: Pick<
  ExecutionObservation,
  "leadId" | "messageId" | "intent" | "guidanceVersion" | "handoffReason" | "knowledgeRefs" | "response" | "state"
>): string {
  return [
    row.leadId,
    row.messageId ?? "",
    row.intent,
    row.state,
    row.guidanceVersion,
    row.handoffReason ?? "",
    row.knowledgeRefs.join("|"),
    row.response ?? "",
  ].join("~");
}

export function recordExecutionObservation(input: {
  leadId: string;
  messageId: string | null;
  messageAt: string | null;
  intent: ScenarioId;
  state: string;
  decision: string;
  keepAutomation: boolean;
  knowledgeRefs: string[];
  response: string | null;
  redactNames?: string[];
}): void {
  const guidanceVersion = readGuidanceVersion();
  const response = input.response
    ? redactText(input.response, input.redactNames)
    : null;
  const entry: ExecutionObservation = {
    id: `obs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    at: new Date().toISOString(),
    leadId: input.leadId,
    messageId: input.messageId,
    messageAt: input.messageAt,
    intent: input.intent,
    state: input.state,
    decision: redactText(input.decision, input.redactNames),
    guidanceVersion,
    ruleIds: [
      `scenario:${input.intent}@${ADMIN_RULESET}`,
      `guidance@${guidanceVersion}`,
    ],
    knowledgeRefs: input.knowledgeRefs.map((title) => redactText(title, input.redactNames)),
    handoffReason: input.keepAutomation ? null : input.intent,
    response,
    apiCalls: [],
    source: "admin-review",
  };
  const current = readExecutionLog();
  const key = observationKey(entry);
  if (current.some((row) => observationKey(row) === key)) return;
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify([entry, ...current].slice(0, 100)));
  } catch {
    /* ignore quota */
  }
  window.dispatchEvent(new Event(LOG_EVENT));
}

export function useExecutionLog(): ExecutionObservation[] {
  const [rows, setRows] = useState(readExecutionLog);
  useEffect(() => {
    const sync = () => setRows(readExecutionLog());
    window.addEventListener(LOG_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(LOG_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return rows;
}

export function diagnoseObservations(
  rows: ExecutionObservation[],
  currentVersion = readGuidanceVersion(),
): Finding[] {
  const known = new Set(JOE_SCENARIOS.map((row) => row.id));
  const findings: Finding[] = [
    {
      kind: "api_unobserved",
      leadId: null,
      messageId: null,
      at: null,
      detail:
        "No worker API call or outcome is on the message. An API failure cannot be isolated here until the worker returns one.",
    },
  ];
  for (const row of rows) {
    const base = {
      leadId: row.leadId,
      messageId: row.messageId,
      at: row.at,
    };
    if (!known.has(row.intent)) {
      findings.push({
        ...base,
        kind: "missing_rule",
        detail: `Intent ${row.intent} is not in the current scenario list.`,
      });
    }
    if (row.intent === "company_property" && row.knowledgeRefs.length === 0) {
      findings.push({
        ...base,
        kind: "retrieval",
        detail: "A company or property question matched no approved note.",
      });
    }
    if (row.knowledgeRefs.length > 1) {
      findings.push({
        ...base,
        kind: "conflict",
        detail: `More than one note was cited: ${row.knowledgeRefs.join(", ")}.`,
      });
    }
    if (row.handoffReason) {
      findings.push({
        ...base,
        kind: "handoff",
        detail: `A person was required. Reason: ${row.handoffReason}.`,
      });
    }
    if (row.guidanceVersion !== currentVersion) {
      findings.push({
        ...base,
        kind: "version_drift",
        detail: `Observed under guidance v${row.guidanceVersion}. Current guidance is v${currentVersion}.`,
      });
    }
  }
  return findings;
}

export function buildConfigExport(input: {
  documents: { id: string; title: string; status: string }[];
  knowledgeError?: string | null;
}) {
  return {
    purpose:
      "Compare this admin's review rules with tickets. Razvan still supplies the worker's effective prompts, guardrails, workflow logic, and configuration versions.",
    exportedAt: new Date().toISOString(),
    forApproval: APPROVAL,
    adminEffective: {
      ruleset: ADMIN_RULESET,
      guidanceVersion: readGuidanceVersion(),
      guidance: readReviewGuidance(),
      scenarios: JOE_SCENARIOS.map((row) => ({
        id: row.id,
        version: ADMIN_RULESET,
        handles: row.handles,
        limit: row.limit,
      })),
      guardrails: GUARDRAILS,
      knowledgePrecedence: KNOWLEDGE_PRECEDENCE,
      knowledgeConflict: KNOWLEDGE_CONFLICT,
    },
    workerEffective: {
      status: "Not in this admin",
      owner: "Razvan",
      prompts: null,
      guardrails: null,
      workflowLogic: null,
      configurationVersions: null,
      needed: [
        "Current effective prompts and their versions",
        "Current effective guardrails and their versions",
        "Workflow logic the worker actually runs",
        "The configuration version to compare with tickets",
      ],
    },
    knowledgeIndex: input.documents.map((doc) => ({
      id: doc.id,
      title: doc.title,
      status: doc.status,
    })),
    knowledgeIndexNote:
      input.knowledgeError ??
      "Titles and status only. File bodies are not in this export.",
    changeHistory: readGuidanceHistory(),
    executionLog: readExecutionLog(),
    findings: diagnoseObservations(readExecutionLog()),
  };
}
