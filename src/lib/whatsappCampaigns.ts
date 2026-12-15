import { useEffect, useState } from "react";
import type {
  LeadStatus,
  WhatsAppLead,
  WhatsAppWebinar,
} from "@/data/whatsappWorkerMock";

export type LeadOrigin = "webinar" | "outbound" | "organic_inbound";

export type ProgressionId =
  | "new"
  | "contacted"
  | "conversation"
  | "qualified"
  | "link_sent"
  | "booked"
  | "with_person"
  | "closed";

export type ProgressionStage = {
  id: ProgressionId;
  label: string;
  order: number;
};

export const PROGRESSION: ProgressionStage[] = [
  { id: "new", label: "New", order: 0 },
  { id: "contacted", label: "Contacted", order: 1 },
  { id: "conversation", label: "In conversation", order: 2 },
  { id: "qualified", label: "Qualified", order: 3 },
  { id: "link_sent", label: "Link sent", order: 4 },
  { id: "booked", label: "Booked", order: 5 },
  { id: "with_person", label: "With a person", order: 6 },
  { id: "closed", label: "Closed", order: 7 },
];

const GENERIC_SOURCES = new Set([
  "",
  "api",
  "admin",
  "admin create",
  "manual",
  "whatsapp",
  "organic",
  "direct",
  "unknown",
  "inbound",
  "unassigned",
]);

export type IntakeCadence = "each_export" | "daily" | "twice_weekly" | "weekly";

export const INTAKE_CADENCE: { id: IntakeCadence; label: string; detail: string }[] =
  [
    {
      id: "each_export",
      label: "Each export",
      detail: "Upload the same day Meta or the registration source produces a file.",
    },
    {
      id: "daily",
      label: "Every weekday",
      detail: "One batch each working day. Leads wait until that run.",
    },
    {
      id: "twice_weekly",
      label: "Twice a week",
      detail: "Two fixed runs. Anything between them waits.",
    },
    {
      id: "weekly",
      label: "Once a week",
      detail: "A weekly batch. This is the slowest intake.",
    },
  ];

export type IntakePolicy = {
  cadence: IntakeCadence;
  owner: string;
};

const INTAKE_KEY = "jm.wa.intakePolicy";
const INTAKE_EVENT = "jm-wa-intake";

export function leadOriginLabel(origin: LeadOrigin): string {
  if (origin === "webinar") return "Webinar";
  if (origin === "organic_inbound") return "Organic inbound";
  return "Outbound";
}

export function isMetaSource(value: string): boolean {
  return /\b(meta|facebook|instagram|\bfb\b|ig ads)\b/i.test(value);
}

export function namedCampaignSource(source: string): string | null {
  const trimmed = source.trim();
  if (GENERIC_SOURCES.has(trimmed.toLowerCase())) return null;
  return trimmed;
}

export function linkedWebinar(
  lead: WhatsAppLead,
  webinars: WhatsAppWebinar[],
): WhatsAppWebinar | null {
  const byId = webinars.find((webinar) =>
    webinar.relevantLeadIds.includes(lead.id),
  );
  if (byId) return byId;
  const source = lead.source.trim().toLowerCase();
  if (source.length < 6) return null;
  return (
    webinars.find((webinar) => {
      const title = webinar.title.trim().toLowerCase();
      return title.length > 6 && (source.includes(title) || title.includes(source));
    }) ?? null
  );
}

export function leadOrigin(
  lead: WhatsAppLead,
  webinars: WhatsAppWebinar[],
): LeadOrigin {
  if (linkedWebinar(lead, webinars)) return "webinar";
  if (namedCampaignSource(lead.source) || !lead.inbound) return "outbound";
  return "organic_inbound";
}

export type CampaignLink = {
  key: string;
  label: string;
  href: string | null;
  identifiable: boolean;
  webinarId: string | null;
};

export function campaignLink(
  lead: WhatsAppLead,
  webinars: WhatsAppWebinar[],
): CampaignLink {
  const webinar = linkedWebinar(lead, webinars);
  if (webinar) {
    return {
      key: `webinar:${webinar.id}`,
      label: webinar.title,
      href: `/whatsapp/webinars/${encodeURIComponent(webinar.id)}`,
      identifiable: true,
      webinarId: webinar.id,
    };
  }
  const named = namedCampaignSource(lead.source);
  if (named) {
    return {
      key: `source:${named.toLowerCase()}`,
      label: named,
      href: null,
      identifiable: true,
      webinarId: null,
    };
  }
  return {
    key: "unlinked",
    label: "No campaign on record",
    href: null,
    identifiable: false,
    webinarId: null,
  };
}

export type Attribution =
  | "meta_to_webinar"
  | "registration_to_webinar"
  | "meta_unlinked"
  | "none";

export function leadAttribution(
  lead: WhatsAppLead,
  webinars: WhatsAppWebinar[],
): Attribution {
  const webinar = linkedWebinar(lead, webinars);
  const meta = isMetaSource(lead.source);
  if (webinar && meta) return "meta_to_webinar";
  if (webinar) return "registration_to_webinar";
  if (meta) return "meta_unlinked";
  return "none";
}

export function attributionLabel(kind: Attribution): string {
  if (kind === "meta_to_webinar") {
    return "Meta → webinar registration → this lead";
  }
  if (kind === "registration_to_webinar") {
    return "Registration or sheet → this webinar";
  }
  if (kind === "meta_unlinked") {
    return "Meta is on the source. No webinar is linked.";
  }
  return "No Meta or webinar attribution on record";
}

const STAGE_BY_STATUS: Record<LeadStatus, ProgressionId> = {
  New: "new",
  "Not Contacted": "new",
  Contacted: "contacted",
  "No Response": "contacted",
  "Active Conversation": "conversation",
  Nurture: "conversation",
  Qualified: "qualified",
  "High Intent": "qualified",
  "Link Sent": "link_sent",
  "Awaiting Booking": "link_sent",
  "Verified Booked": "booked",
  "Human Handoff": "with_person",
  Closed: "closed",
  "Opted Out": "closed",
};

export function progressionStage(lead: WhatsAppLead): ProgressionStage {
  if (lead.bookingState === "verified" || lead.status === "Verified Booked") {
    return PROGRESSION[5]!;
  }
  if (lead.optedOut || lead.status === "Opted Out" || lead.status === "Closed") {
    return PROGRESSION[7]!;
  }
  const id = STAGE_BY_STATUS[lead.status] ?? "new";
  return PROGRESSION.find((stage) => stage.id === id) ?? PROGRESSION[0]!;
}

export type CampaignReport = {
  key: string;
  label: string;
  href: string | null;
  identifiable: boolean;
  origins: Record<LeadOrigin, number>;
  stages: Record<ProgressionId, number>;
  metaToWebinar: number;
  leads: WhatsAppLead[];
};

function emptyStages(): Record<ProgressionId, number> {
  return {
    new: 0,
    contacted: 0,
    conversation: 0,
    qualified: 0,
    link_sent: 0,
    booked: 0,
    with_person: 0,
    closed: 0,
  };
}

export function campaignReports(
  leads: WhatsAppLead[],
  webinars: WhatsAppWebinar[],
): CampaignReport[] {
  const groups = new Map<string, CampaignReport>();
  for (const lead of leads) {
    const link = campaignLink(lead, webinars);
    const origin = leadOrigin(lead, webinars);
    const stage = progressionStage(lead);
    let row = groups.get(link.key);
    if (!row) {
      row = {
        key: link.key,
        label: link.label,
        href: link.href,
        identifiable: link.identifiable,
        origins: { webinar: 0, outbound: 0, organic_inbound: 0 },
        stages: emptyStages(),
        metaToWebinar: 0,
        leads: [],
      };
      groups.set(link.key, row);
    }
    row.origins[origin] += 1;
    row.stages[stage.id] += 1;
    if (leadAttribution(lead, webinars) === "meta_to_webinar") {
      row.metaToWebinar += 1;
    }
    row.leads.push(lead);
  }
  return [...groups.values()].sort((a, b) => {
    if (a.identifiable !== b.identifiable) return a.identifiable ? -1 : 1;
    return b.leads.length - a.leads.length || a.label.localeCompare(b.label);
  });
}

export function readIntakePolicy(): IntakePolicy {
  try {
    const raw = localStorage.getItem(INTAKE_KEY);
    if (!raw) return { cadence: "each_export", owner: "" };
    const parsed = JSON.parse(raw) as Partial<IntakePolicy>;
    const cadence = INTAKE_CADENCE.some((row) => row.id === parsed.cadence)
      ? (parsed.cadence as IntakeCadence)
      : "each_export";
    return {
      cadence,
      owner: typeof parsed.owner === "string" ? parsed.owner : "",
    };
  } catch {
    return { cadence: "each_export", owner: "" };
  }
}

export function writeIntakePolicy(policy: IntakePolicy): void {
  try {
    localStorage.setItem(INTAKE_KEY, JSON.stringify(policy));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(INTAKE_EVENT));
}

export function useIntakePolicy(): [IntakePolicy, (policy: IntakePolicy) => void] {
  const [policy, setPolicy] = useState(readIntakePolicy);
  useEffect(() => {
    const sync = () => setPolicy(readIntakePolicy());
    window.addEventListener(INTAKE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(INTAKE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return [policy, writeIntakePolicy];
}
