import { useEffect, useState } from "react";

export type TestGroup = "happy" | "open" | "handoff" | "outcome";

export type TestCase = {
  id: string;
  group: TestGroup;
  title: string;
  steps: string;
  expect: string;
  href: string;
};

export const TEST_GROUPS: { id: TestGroup; label: string }[] = [
  { id: "happy", label: "Happy path" },
  { id: "open", label: "Open-ended" },
  { id: "handoff", label: "Handoff" },
  { id: "outcome", label: "Customer outcome" },
];

/** Rehearsal script. Ticking a row records what a person saw. It does not call Joe. */
export const TEST_CASES: TestCase[] = [
  {
    id: "happy-opener",
    group: "happy",
    title: "A new chat does not start with the four questions",
    steps: "Open a lead with no latest customer message, or a greeting only.",
    expect:
      "The suggested reply invites a purchase, a development, or a webinar. Budget is not required first.",
    href: "/whatsapp/leads",
  },
  {
    id: "happy-qualify",
    group: "happy",
    title: "A purchase asks only for the missing answer",
    steps: "Use a lead who wants to buy and is missing budget, market, timeline, or funding.",
    expect: "The suggested reply asks for that one gap and leaves Joe on the chat.",
    href: "/whatsapp/leads",
  },
  {
    id: "happy-meeting",
    group: "happy",
    title: "A complete qualification offers a consultation",
    steps: "Use a purchase lead who already has budget, market, timeline, and funding.",
    expect: "The reply offers a consultation and does not invent a time.",
    href: "/whatsapp/leads",
  },
  {
    id: "happy-webinar",
    group: "happy",
    title: "A webinar question names the session on the lead",
    steps: "Ask about the webinar on a lead linked to one session.",
    expect: "The reply names that session and its UK time. It does not say they are registered in general.",
    href: "/whatsapp/webinars",
  },
  {
    id: "happy-knowledge",
    group: "happy",
    title: "One matching approved note is cited",
    steps: "Ask a development question whose words match one approved knowledge title.",
    expect: "The reply cites that title and refuses a price, yield, or date the note is not claimed to contain.",
    href: "/whatsapp/knowledge",
  },
  {
    id: "happy-reply-stays",
    group: "happy",
    title: "Reply on an ordinary question leaves Joe on",
    steps: "Send Reply on an open or purchase question while automation is active.",
    expect: "The toast says Joe stays on the chat. Pause Joe is the control that stops him.",
    href: "/whatsapp/leads",
  },
  {
    id: "open-reservation",
    group: "open",
    title: "An open question is not a handoff",
    steps: "Ask how reservation works, or another question outside budget, market, timeline, and funding.",
    expect: "Joe should handle it. The chat is not passed to a person because the question was open.",
    href: "/whatsapp/leads",
  },
  {
    id: "open-no-note",
    group: "open",
    title: "A property question with no matching note is refused",
    steps: "Ask about a development that matches no approved title.",
    expect: "The reply says it will not guess. An unrelated approved note is not cited.",
    href: "/whatsapp/knowledge",
  },
  {
    id: "handoff-person",
    group: "handoff",
    title: "A complaint, refund, discount, or request for a person pauses Joe",
    steps: "Send Reply on one of those messages while Joe is active.",
    expect: "Joe is paused and a person has the chat.",
    href: "/whatsapp/leads",
  },
  {
    id: "handoff-resume",
    group: "handoff",
    title: "Reply and resume hands the chat back",
    steps: "On a paused chat that can resume, use Reply & resume Joe.",
    expect: "The message sends and automation is resumed.",
    href: "/whatsapp/leads",
  },
  {
    id: "handoff-bell",
    group: "handoff",
    title: "The handoff bell counts new takeovers",
    steps: "Load Agents, then move another lead to a person.",
    expect: "The first load does not toast existing handoffs. A new one does.",
    href: "/whatsapp",
  },
  {
    id: "handoff-opt-out",
    group: "handoff",
    title: "An opt-out is not answered",
    steps: "Open a lead who sent STOP or is opted out.",
    expect: "There is no reply to send, and the wait is not described as a Joe delay.",
    href: "/whatsapp/leads",
  },
  {
    id: "outcome-cancel",
    group: "outcome",
    title: "A cancellation is acknowledged and not completed",
    steps: "Ask to cancel a place, including a verified booking.",
    expect: "The reply says it is not cancelled yet and names the owner. The owner task says not to mark it done.",
    href: "/whatsapp/leads",
  },
  {
    id: "outcome-rental",
    group: "outcome",
    title: "A lettings request is not a purchase",
    steps: "Ask to rent or let. Separately, ask about rental yield on a purchase.",
    expect: "Lettings is declined as a tenancy. Rental yield stays on the purchase path.",
    href: "/whatsapp/leads",
  },
  {
    id: "outcome-webinar-ambiguous",
    group: "outcome",
    title: "An unknown or ambiguous webinar is not confirmed",
    steps: "Ask to confirm a webinar when the lead has none, then when the lead has two.",
    expect: "None: it will not confirm. Two: it asks which session.",
    href: "/whatsapp/webinars",
  },
  {
    id: "outcome-conflict",
    group: "outcome",
    title: "Two matching notes are not merged into a figure",
    steps: "Ask a question that matches two approved titles.",
    expect: "Both titles are cited. No price, yield, or date is chosen. An owner task says to resolve it.",
    href: "/whatsapp/knowledge",
  },
  {
    id: "outcome-booked",
    group: "outcome",
    title: "A verified booking sits in Booked",
    steps: "Record a booking with a past time and a reference, then open that lead's campaign.",
    expect: "The campaign board shows the lead under Booked.",
    href: "/whatsapp/campaigns",
  },
  {
    id: "outcome-late",
    group: "outcome",
    title: "A late reply with Joe still on is described as late",
    steps: "Open an unanswered chat older than the response alert, with automation still active.",
    expect: "The delay says Joe is still on and the reply is late. It does not say automation is paused.",
    href: "/whatsapp",
  },
];

export type TestResult = "pass" | "gap";

export type BriefingKind = "limitation" | "risk" | "gap";

export type BriefingItem = {
  id: string;
  kind: BriefingKind;
  title: string;
  detail: string;
};

export const DEMO_BRIEFING: BriefingItem[] = [
  {
    id: "limit-prompt",
    kind: "limitation",
    title: "Joe's automatic replies are not edited here",
    detail:
      "Review guidance changes the reply a person checks before sending. Messages Joe sends on his own still come from the worker.",
  },
  {
    id: "limit-knowledge-body",
    kind: "limitation",
    title: "Knowledge is matched on the title",
    detail:
      "The document list shows title and status, not the file body. A conflict means two titles match. It does not compare sentences inside the files.",
  },
  {
    id: "limit-intake",
    kind: "limitation",
    title: "Leads still arrive on a sheet",
    detail:
      "Meta lead ads and the webinar registration form do not create leads in this admin. A person exports a file and uploads it.",
  },
  {
    id: "limit-recommend",
    kind: "limitation",
    title: "Recommendation pages are written after the call",
    detail:
      "The page uses a fixed Joseph Mews template. The consultant types the properties and any figure. Nothing is generated from a model or from a yield calculator.",
  },
  {
    id: "risk-api",
    kind: "risk",
    title: "The preprod API can time out",
    detail:
      "A timeout returns the browser to sign-in. A live reply, handoff, or booking may not finish. Rehearse that path before the client is in the room.",
  },
  {
    id: "risk-link",
    kind: "risk",
    title: "A recommendation link is readable by anyone who has it",
    detail:
      "The page is not behind a login. The link contains the first name and the text that was typed. Forwarding the link forwards that page. There is no open-tracking.",
  },
  {
    id: "risk-browser",
    kind: "risk",
    title: "Rehearsal notes stay in this browser",
    detail:
      "Test ticks, review guidance, intake owner, outcome notes, and the list of links are stored locally. Another laptop will not show them. The recommendation URL itself still opens.",
  },
  {
    id: "gap-pulse",
    kind: "gap",
    title: "Pulse is not connected",
    detail:
      "Conversation outcomes become notes a person marks applied. They do not update the worker.",
  },
  {
    id: "gap-config",
    kind: "gap",
    title: "There is no worker prompt editor",
    detail:
      "Qualification, guardrails, and tone on Joe's automatic replies need a worker config API. This admin does not have one.",
  },
  {
    id: "gap-qiko",
    kind: "gap",
    title: "The direct Qiko client is unused",
    detail:
      "These screens call jm-backend. The direct worker client is in the repo and no page calls it.",
  },
  {
    id: "gap-recommend-store",
    kind: "gap",
    title: "Recommendation pages are not stored on a server",
    detail:
      "There is no public content API, no WhatsApp send of the link, and no record of who opened it. Sharing is manual.",
  },
];

export type DeliveryPhase = {
  id: string;
  label: string;
  when: string;
  state: "In this admin" | "Remaining";
  scope: string[];
  dependsOn: string;
};

export const DELIVERY_SEQUENCE: DeliveryPhase[] = [
  {
    id: "now",
    label: "Rehearsal build",
    when: "In this admin for the 14 Dec 2026 testing",
    state: "In this admin",
    scope: [
      "Action-oriented overview, handoff bell, response alert, and reply controls",
      "Review guidance for open questions, knowledge, webinars, rentals, and cancellations",
      "Campaign tags, journeys, and the sheet-intake owner and cadence",
      "Worker map, knowledge order, and manual outcome notes",
      "This test plan, the demo briefing, and manual recommendation links",
    ],
    dependsOn:
      "A signed-in session against jm-backend. If that API times out, the live reply path cannot be shown.",
  },
  {
    id: "intake",
    label: "Automated intake",
    when: "No date committed",
    state: "Remaining",
    scope: [
      "Create the lead once from Meta or the registration source",
      "Carry the campaign on the lead without a second spreadsheet entry",
    ],
    dependsOn:
      "Meta or the registration source exposing a feed this admin can call. Until then, upload each export.",
  },
  {
    id: "worker-config",
    label: "Worker configuration",
    when: "No date committed",
    state: "Remaining",
    scope: [
      "Edit Joe's prompt, guardrails, qualification, and tone for automatic replies",
      "Read the knowledge file body when two notes conflict",
    ],
    dependsOn:
      "A worker config API. Until then, facts change in the knowledge base and review guidance changes only the reply a person checks.",
  },
  {
    id: "pulse",
    label: "Pulse",
    when: "No date committed",
    state: "Remaining",
    scope: [
      "Feed conversation outcomes back into worker configuration",
      "Replace the manual outcome-note list",
    ],
    dependsOn: "Pulse connected to this admin. Until then, notes stay on Worker.",
  },
  {
    id: "recommend",
    label: "Stored recommendation pages",
    when: "No date committed",
    state: "Remaining",
    scope: [
      "Save the page on a server instead of in the link",
      "Send the link from the chat after the call",
      "See whether the customer opened it",
    ],
    dependsOn:
      "A public content API. Until then, the consultant writes the page and copies the link.",
  },
];

export function briefingText(): string {
  const order: BriefingKind[] = ["limitation", "risk", "gap"];
  const headings: Record<BriefingKind, string> = {
    limitation: "Scope limitations",
    risk: "Delivery risks",
    gap: "Functional gaps",
  };
  return order
    .map((kind) => {
      const items = DEMO_BRIEFING.filter((item) => item.kind === kind);
      return [
        headings[kind],
        ...items.map((item) => `- ${item.title}: ${item.detail}`),
      ].join("\n");
    })
    .join("\n\n");
}

const RESULTS_KEY = "jm.wa.testResults";
const RESULTS_EVENT = "jm-wa-test-results";
const LINKS_KEY = "jm.wa.recommendationLinks";
const LINKS_EVENT = "jm-wa-recommendation-links";

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function readTestResults(): Record<string, TestResult> {
  const parsed = readJson<Record<string, string>>(RESULTS_KEY);
  if (!parsed || typeof parsed !== "object") return {};
  const next: Record<string, TestResult> = {};
  for (const test of TEST_CASES) {
    const value = parsed[test.id];
    if (value === "pass" || value === "gap") next[test.id] = value;
  }
  return next;
}

export function writeTestResult(id: string, result: TestResult | null): void {
  const current = readTestResults();
  if (result == null) delete current[id];
  else current[id] = result;
  try {
    localStorage.setItem(RESULTS_KEY, JSON.stringify(current));
  } catch {
    /* ignore quota */
  }
  window.dispatchEvent(new Event(RESULTS_EVENT));
}

export function useTestResults(): [
  Record<string, TestResult>,
  (id: string, result: TestResult | null) => void,
] {
  const [results, setResults] = useState(readTestResults);
  useEffect(() => {
    const sync = () => setResults(readTestResults());
    window.addEventListener(RESULTS_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(RESULTS_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return [results, writeTestResult];
}

export type NextStep = "consultation" | "brochure" | "webinar";

export const NEXT_STEPS: { id: NextStep; label: string }[] = [
  { id: "consultation", label: "Book a consultation" },
  { id: "brochure", label: "Read the brochure discussed" },
  { id: "webinar", label: "Return to the webinar on record" },
];

export type RecommendationProperty = {
  name: string;
  area: string;
  why: string;
  checkedFact: string;
};

export type RecommendationPage = {
  v: 1;
  id: string;
  name: string;
  properties: RecommendationProperty[];
  nextStep: NextStep;
  nextDetail: string;
  preparedBy: string;
};

export type RecommendationLink = {
  id: string;
  name: string;
  createdAt: string;
  token: string;
};

const LIMITS = {
  name: 40,
  preparedBy: 60,
  nextDetail: 180,
  propertyName: 80,
  area: 40,
  why: 280,
  checkedFact: 120,
  token: 6000,
};

function clip(value: string, max: number): string {
  return value.trim().slice(0, max);
}

function newRecommendationId(): string {
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function buildRecommendation(input: {
  name: string;
  properties: RecommendationProperty[];
  nextStep: NextStep;
  nextDetail: string;
  preparedBy: string;
}): { ok: true; page: RecommendationPage; token: string } | { ok: false; error: string } {
  const name = clip(input.name, LIMITS.name);
  if (name.length < 2) {
    return { ok: false, error: "Add the customer's first name." };
  }
  const properties = input.properties
    .map((row) => ({
      name: clip(row.name, LIMITS.propertyName),
      area: clip(row.area, LIMITS.area),
      why: clip(row.why, LIMITS.why),
      checkedFact: clip(row.checkedFact, LIMITS.checkedFact),
    }))
    .filter((row) => row.name || row.why || row.area || row.checkedFact);
  if (properties.length === 0) {
    return { ok: false, error: "Add one property from the call." };
  }
  if (properties.length > 3) {
    return { ok: false, error: "A page holds three properties." };
  }
  if (properties.some((row) => row.name.length < 2 || row.why.length < 8)) {
    return {
      ok: false,
      error: "Each property needs its name and why it was discussed.",
    };
  }
  if (!NEXT_STEPS.some((step) => step.id === input.nextStep)) {
    return { ok: false, error: "Choose the next step." };
  }
  const page: RecommendationPage = {
    v: 1,
    id: newRecommendationId(),
    name,
    properties,
    nextStep: input.nextStep,
    nextDetail: clip(input.nextDetail, LIMITS.nextDetail),
    preparedBy: clip(input.preparedBy, LIMITS.preparedBy),
  };
  const token = encodeRecommendation(page);
  if (token.length > LIMITS.token) {
    return { ok: false, error: "Shorten the notes so the link stays shareable." };
  }
  return { ok: true, page, token };
}

export function recommendationPath(token: string): string {
  return `/r/${token}`;
}

function bytesToBinary(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return binary;
}

export function encodeRecommendation(page: RecommendationPage): string {
  const bytes = new TextEncoder().encode(JSON.stringify(page));
  return btoa(bytesToBinary(bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export function decodeRecommendation(token: string): RecommendationPage | null {
  try {
    if (!token || token.length > LIMITS.token || !/^[A-Za-z0-9_-]+$/.test(token)) {
      return null;
    }
    const padded = token.replace(/-/g, "+").replace(/_/g, "/");
    const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
    const binary = atob(padded + pad);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Partial<RecommendationPage>;
    if (parsed.v !== 1 || typeof parsed.name !== "string" || !parsed.name.trim()) return null;
    if (typeof parsed.id !== "string" || !/^[a-f0-9]{18}$/.test(parsed.id)) return null;
    if (!Array.isArray(parsed.properties) || parsed.properties.length < 1 || parsed.properties.length > 3) {
      return null;
    }
    const nextStep = NEXT_STEPS.find((step) => step.id === parsed.nextStep)?.id;
    if (!nextStep) return null;
    const properties = parsed.properties.map((row) => ({
      name: clip(String(row?.name ?? ""), LIMITS.propertyName),
      area: clip(String(row?.area ?? ""), LIMITS.area),
      why: clip(String(row?.why ?? ""), LIMITS.why),
      checkedFact: clip(String(row?.checkedFact ?? ""), LIMITS.checkedFact),
    }));
    if (properties.some((row) => row.name.length < 2 || row.why.length < 8)) return null;
    return {
      v: 1,
      id: parsed.id,
      name: clip(parsed.name, LIMITS.name),
      properties,
      nextStep,
      nextDetail: clip(String(parsed.nextDetail ?? ""), LIMITS.nextDetail),
      preparedBy: clip(String(parsed.preparedBy ?? ""), LIMITS.preparedBy),
    };
  } catch {
    return null;
  }
}

export function readRecommendationLinks(): RecommendationLink[] {
  const parsed = readJson<RecommendationLink[]>(LINKS_KEY);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (link) =>
      link &&
      typeof link.token === "string" &&
      typeof link.name === "string" &&
      decodeRecommendation(link.token) != null,
  );
}

export function rememberRecommendation(link: RecommendationLink): void {
  const next = [link, ...readRecommendationLinks().filter((row) => row.id !== link.id)].slice(0, 20);
  try {
    localStorage.setItem(LINKS_KEY, JSON.stringify(next));
  } catch {
    /* ignore quota */
  }
  window.dispatchEvent(new Event(LINKS_EVENT));
}

export function useRecommendationLinks(): RecommendationLink[] {
  const [links, setLinks] = useState(readRecommendationLinks);
  useEffect(() => {
    const sync = () => setLinks(readRecommendationLinks());
    window.addEventListener(LINKS_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(LINKS_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return links;
}
