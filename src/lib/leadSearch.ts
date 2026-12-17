/**
 * Lead / conversation search shared by the inbox and the leads page.
 *
 * Free text matches across many fields, every word must match (AND), and phone
 * numbers match whatever the formatting ("07700 900123" finds "+447700900123").
 * Operators narrow to one field:
 *
 *   owner:alex  market:uae  status:"human handoff"  source:birmingham
 *   label:vip  webinar:dubai  phone:900123  email:@example.com
 *   interest:high  booking:verified  location:leeds  name:khan
 *   is:overdue  is:unread  is:handoff  is:booked  is:optedout  is:unassigned
 *   -is:booked  -owner:alex  -"not contacted"      (a leading "-" excludes)
 *
 * Pure so it can be unit-tested without React.
 */
import type { WhatsAppLead } from "@/data/whatsappWorkerMock";

export const SEARCH_FIELDS = [
  "name",
  "phone",
  "email",
  "owner",
  "market",
  "status",
  "source",
  "label",
  "webinar",
  "interest",
  "booking",
  "location",
] as const;
export type SearchField = (typeof SEARCH_FIELDS)[number];

export const SEARCH_FLAGS = [
  "unread",
  "overdue",
  "unanswered",
  "followup",
  "handoff",
  "person",
  "joe",
  "snoozed",
  "resolved",
  "booked",
  "linksent",
  "optedout",
  "unassigned",
  "conflict",
  "nocontact",
  "noconsent",
] as const;
export type SearchFlag = (typeof SEARCH_FLAGS)[number];

/** What a row exposes to the matcher. Built once per row, then reused. */
export type SearchDoc = {
  /** Lower-cased free-text haystack. */
  text: string;
  /** Digits of the phone number, for formatting-insensitive matching. */
  digits: string;
  fields: Partial<Record<SearchField, string>>;
  flags: ReadonlySet<string>;
};

export type ParsedTerm = {
  value: string;
  negate: boolean;
  /** Set when the term looks like (part of) a phone number. */
  digits: string | null;
};
export type ParsedOp = { field: SearchField; value: string; negate: boolean };
export type ParsedFlag = { flag: SearchFlag; negate: boolean };

export type ParsedSearch = {
  terms: ParsedTerm[];
  ops: ParsedOp[];
  flags: ParsedFlag[];
  empty: boolean;
};

const TOKEN_RE = /(-?)(?:([a-z]+):)?(?:"([^"]*)"|(\S+))/gi;
const PHONE_LIKE_RE = /^\+?[\d][\d\s().-]{2,}$/;

function isField(key: string): key is SearchField {
  return (SEARCH_FIELDS as readonly string[]).includes(key);
}
function isFlag(value: string): value is SearchFlag {
  return (SEARCH_FLAGS as readonly string[]).includes(value);
}

export function parseSearch(raw: string): ParsedSearch {
  const terms: ParsedTerm[] = [];
  const ops: ParsedOp[] = [];
  const flags: ParsedFlag[] = [];
  const input = raw.trim();
  if (input) {
    for (const match of input.matchAll(TOKEN_RE)) {
      const negate = match[1] === "-";
      const key = match[2]?.toLowerCase();
      const quoted = match[3];
      const bare = match[4];
      const value = (quoted ?? bare ?? "").trim().toLowerCase();
      if (!value) continue;
      if (key === "is" && isFlag(value)) {
        flags.push({ flag: value, negate });
        continue;
      }
      if (key && isField(key)) {
        ops.push({ field: key, value, negate });
        continue;
      }
      // Unknown "key:" prefix (or none): treat the whole token as plain text.
      const text = key ? `${key}:${value}` : value;
      const digits = PHONE_LIKE_RE.test(text) ? text.replace(/\D/g, "") : null;
      terms.push({ value: text, negate, digits: digits && digits.length >= 3 ? digits : null });
    }
  }
  return {
    terms,
    ops,
    flags,
    empty: terms.length === 0 && ops.length === 0 && flags.length === 0,
  };
}

function digitsMatch(docDigits: string, termDigits: string): boolean {
  if (!docDigits) return false;
  if (docDigits.includes(termDigits)) return true;
  // UK local format: 07700… should find +44 7700…
  return termDigits.startsWith("0") && docDigits.includes(termDigits.slice(1));
}

export function matchesParsedSearch(doc: SearchDoc, parsed: ParsedSearch): boolean {
  if (parsed.empty) return true;
  for (const term of parsed.terms) {
    const hit =
      doc.text.includes(term.value) ||
      (term.digits != null && digitsMatch(doc.digits, term.digits));
    if (hit === term.negate) return false;
  }
  for (const op of parsed.ops) {
    const fieldValue = (doc.fields[op.field] ?? "").toLowerCase();
    let hit: boolean;
    if (op.field === "phone") {
      const d = op.value.replace(/\D/g, "");
      hit = d ? digitsMatch(doc.digits, d) : fieldValue.includes(op.value);
    } else if (op.value === "none" || op.value === "unassigned") {
      // `owner:none` finds rows with no value for that field.
      hit = fieldValue.trim() === "" || fieldValue.includes(op.value);
    } else {
      hit = fieldValue.includes(op.value);
    }
    if (hit === op.negate) return false;
  }
  for (const f of parsed.flags) {
    if (doc.flags.has(f.flag) === f.negate) return false;
  }
  return true;
}

export function matchesSearchText(doc: SearchDoc, query: string): boolean {
  return matchesParsedSearch(doc, parseSearch(query));
}

/** Count of distinct things the query narrows by, for a "filters" badge. */
export function searchOperatorCount(parsed: ParsedSearch): number {
  return parsed.ops.length + parsed.flags.length;
}

type DocExtras = {
  webinar?: string | null;
  labels?: string[];
  preview?: string;
  assignee?: string | null;
  flags?: Iterable<string>;
};

export function buildSearchDoc(lead: WhatsAppLead, extras: DocExtras = {}): SearchDoc {
  const owner = (extras.assignee ?? lead.ownerName ?? "").trim();
  const labels = extras.labels ?? [];
  const locations = lead.preferredLocations.join(" ");
  const flags = new Set<string>(extras.flags ?? []);
  if (lead.optedOut || lead.status === "Opted Out") flags.add("optedout");
  if (!owner) flags.add("unassigned");
  if (lead.hasConflict) flags.add("conflict");
  if (lead.bookingState === "verified" || lead.status === "Verified Booked") flags.add("booked");
  if (lead.bookingState === "link_sent" || lead.bookingState === "awaiting") flags.add("linksent");
  if (!lead.lastContactedAt && !lead.lastResponseAt) flags.add("nocontact");
  if (!lead.whatsappConsent && !lead.optedOut) flags.add("noconsent");
  const bookingText = [lead.bookingState, lead.bookingEvidence ?? ""].join(" ");
  const text = [
    lead.name,
    lead.phone,
    lead.email,
    lead.source,
    lead.status,
    lead.stage,
    lead.market,
    lead.interest,
    lead.readiness,
    lead.funding,
    lead.timeline,
    lead.conversationSummary,
    lead.profileNotes,
    lead.outreachNote,
    locations,
    bookingText,
    owner,
    lead.assignedRep,
    extras.preview ?? "",
    extras.webinar ?? "",
    ...labels,
  ]
    .join(" ")
    .toLowerCase();
  return {
    text,
    digits: lead.phone.replace(/\D/g, ""),
    fields: {
      name: lead.name,
      phone: lead.phone,
      email: lead.email,
      owner,
      market: lead.market,
      status: lead.status,
      source: lead.source,
      label: labels.join(" "),
      webinar: extras.webinar ?? "",
      interest: lead.interest,
      booking: bookingText,
      location: locations,
    },
    flags,
  };
}

export const SEARCH_HINTS: { example: string; meaning: string }[] = [
  { example: "07700 900123", meaning: "Phone, any formatting" },
  { example: "owner:alex", meaning: "Assigned to a person" },
  { example: "owner:none", meaning: "Nobody owns it" },
  { example: "market:uae", meaning: "UK, UAE or UK + UAE" },
  { example: 'status:"human handoff"', meaning: "Pipeline status" },
  { example: "source:birmingham", meaning: "Where the lead came from" },
  { example: "webinar:dubai", meaning: "Linked webinar" },
  { example: "location:leeds", meaning: "Preferred location" },
  { example: "booking:verified", meaning: "Booking state or reference" },
  { example: "is:overdue", meaning: "Also unread, unanswered, handoff, booked, optedout, unassigned…" },
  { example: "-is:booked", meaning: "A leading minus excludes" },
];
