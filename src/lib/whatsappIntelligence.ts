import type {
  KnowledgeDocument,
  WhatsAppLead,
  WhatsAppThreadMessage,
  WhatsAppWebinar,
} from "@/data/whatsappWorkerMock";
import {
  automationMode,
  conversationFlags,
  formatUkDateTime,
  type AutomationMode,
} from "@/lib/whatsappOps";
import {
  citeKnowledge,
  fillReviewName,
  type ReviewGuidance,
  DEFAULT_REVIEW_GUIDANCE,
} from "@/lib/whatsappWorkerConfig";

export type ScenarioId =
  | "opt_out"
  | "cancellation"
  | "webinar"
  | "rental"
  | "company_property"
  | "investment_sale"
  | "qualification"
  | "open_ended"
  | "human_required";

export type ScenarioContract = {
  id: ScenarioId;
  handles: string;
  limit: string;
};

/** What Joe covers, and what stays with a person or outside this service. */
export const JOE_SCENARIOS: ScenarioContract[] = [
  {
    id: "open_ended",
    handles: "Questions that are not budget, market, timeline, or funding.",
    limit: "Joe stays on the chat. A person is not required just because the question is open.",
  },
  {
    id: "company_property",
    handles: "Who Joseph Mews is, and facts that appear in an approved knowledge note.",
    limit: "Joe does not invent a price, yield, or completion date that is not in those notes.",
  },
  {
    id: "investment_sale",
    handles: "Buying an investment property.",
    limit: "A rental or lettings enquiry is a different request.",
  },
  {
    id: "rental",
    handles: "Recognises a request to rent or let.",
    limit: "Joseph Mews sells investment property. Joe does not offer a tenancy.",
  },
  {
    id: "webinar",
    handles: "Confirms the webinar named on this lead's registration.",
    limit: "Joe does not send a generic “you're registered” when the event is unknown or ambiguous.",
  },
  {
    id: "cancellation",
    handles: "Acknowledges a cancel request and names the owner who must action it.",
    limit: "The chat does not say the cancellation is already done.",
  },
  {
    id: "human_required",
    handles: "Complaints, refunds, discounts, and a request to speak to a person.",
    limit: "Joe pauses and a person replies.",
  },
  {
    id: "opt_out",
    handles: "A STOP or opt-out.",
    limit: "No further WhatsApp message.",
  },
];

export type ConversationInsight = {
  scenario: ScenarioId;
  title: string;
  /** Basic questions stay with Joe. Pause only when a person must act. */
  keepAutomation: boolean;
  why: string;
  limitation: string;
  reply: string | null;
  replyLabel: string;
  knowledgeRefs: string[];
  ownerTask: string | null;
  delayHeadline: string;
  delayDetail: string;
  tone: string;
};

const QUALIFICATION = ["budget", "market", "timeline", "funding"] as const;

function lastLeadText(messages: WhatsAppThreadMessage[]): string {
  const message = [...messages]
    .reverse()
    .find((row) => row.role === "lead" && row.body.trim());
  return message?.body.trim() ?? "";
}

function firstName(lead: WhatsAppLead): string {
  return lead.name.trim().split(/\s+/)[0] || "there";
}

function ownerName(lead: WhatsAppLead): string {
  const name = lead.ownerName?.trim() || lead.assignedRep?.trim();
  if (!name || name === "Unassigned") return "the assigned owner";
  return name;
}

export function isRentalEnquiry(text: string): boolean {
  const value = text.toLowerCase();
  if (/\brental yield\b/.test(value) && !/\b(to rent|want to rent|rent a|lettings?|tenant)\b/.test(value)) {
    return false;
  }
  return /\b(rent|rental|lettings?|to-?let|tenant|tenancy)\b/.test(value);
}

export function classifyMessage(text: string): ScenarioId {
  const value = text.trim();
  if (!value) return "qualification";
  if (/^(stop|unsubscribe|opt[\s-]*out)\b/i.test(value)) return "opt_out";
  if (
    /\b(solicitor|lawsuit|refund|complaint|discount|best price|speak to (a )?(human|person|manager))\b/i.test(
      value,
    )
  ) {
    return "human_required";
  }
  if (
    /\b(cancel|cancellation|can'?t attend|cannot attend|won'?t attend|not coming|pull out)\b/i.test(
      value,
    )
  ) {
    return "cancellation";
  }
  if (
    /\bwebinars?\b/i.test(value) ||
    (/\b(registered|registration|signed up)\b/i.test(value) &&
      /\b(webinar|event|session)\b/i.test(value))
  ) {
    return "webinar";
  }
  if (isRentalEnquiry(value)) return "rental";
  if (
    /\b(joseph mews|who are you|your company|developments?|completion|service charge|ground rent|brochure|where are you based)\b/i.test(
      value,
    )
  ) {
    return "company_property";
  }
  if (/\b(buy|invest|investment|off-?plan|purchase|portfolio|yield)\b/i.test(value)) {
    return "investment_sale";
  }
  return "open_ended";
}

function webinarsForLead(
  lead: WhatsAppLead,
  webinars: WhatsAppWebinar[],
  text: string,
): WhatsAppWebinar[] {
  const named = webinars.filter((webinar) => {
    const title = webinar.title.trim().toLowerCase();
    return title.length > 6 && text.toLowerCase().includes(title);
  });
  if (named.length) return named;
  return webinars.filter((webinar) => webinar.relevantLeadIds.includes(lead.id));
}

function webinarLabel(webinar: WhatsAppWebinar): string {
  const when = webinar.scheduledAt
    ? formatUkDateTime(webinar.scheduledAt)
    : "the scheduled time";
  const zone = webinar.timezone || "Europe/London";
  return `${webinar.title} on ${when} (${zone})`;
}

function delayCopy(
  lead: WhatsAppLead,
  mode: AutomationMode,
  slaMinutes: number,
  now: number,
  channelConnected: boolean | null,
): { headline: string; detail: string } {
  const flags = conversationFlags(lead, slaMinutes, now);
  const channel =
    channelConnected === false
      ? " Interakt is offline, so a send waits on the channel."
      : "";
  if (mode === "blocked") {
    return {
      headline: "No automated reply",
      detail: "This lead opted out. The wait is not a Joe delay.",
    };
  }
  if (mode === "human") {
    return {
      headline: "Waiting on a person",
      detail: `Automation is paused. Joe will not reply until you hand the chat back.${channel}`,
    };
  }
  if (mode === "paused") {
    return {
      headline: "Automation is paused",
      detail: `Joe is not replying. A person has to act before the chat continues.${channel}`,
    };
  }
  if (flags.overdue) {
    return {
      headline: "Joe is still on, and the reply is late",
      detail: `Automation has not been paused. The lead has waited past the ${slaMinutes}-minute alert.${channel}`,
    };
  }
  if (flags.unanswered) {
    return {
      headline: "Joe is still replying",
      detail: `Automation is on. The lead is inside the ${slaMinutes}-minute alert.${channel}`,
    };
  }
  if (flags.followUpDue) {
    return {
      headline: "Follow-up is due, automation is on",
      detail: `We spoke last. Joe has not been paused.${channel}`,
    };
  }
  return {
    headline: "Joe is replying",
    detail: `Automation is on. A pause only happens when a person takes the chat.${channel}`,
  };
}

export function readConversation(input: {
  lead: WhatsAppLead;
  messages: WhatsAppThreadMessage[];
  documents: KnowledgeDocument[];
  webinars: WhatsAppWebinar[];
  slaMinutes: number;
  now?: number;
  channelConnected?: boolean | null;
  guidance?: ReviewGuidance;
}): ConversationInsight {
  const guidance = input.guidance ?? DEFAULT_REVIEW_GUIDANCE;
  const now = input.now ?? Date.now();
  const text = lastLeadText(input.messages);
  const scenario = input.lead.optedOut ? "opt_out" : classifyMessage(text);
  const mode = automationMode(input.lead);
  const delay = delayCopy(
    input.lead,
    mode,
    input.slaMinutes,
    now,
    input.channelConnected ?? null,
  );
  const name = firstName(input.lead);
  const owner = ownerName(input.lead);
  const contract = JOE_SCENARIOS.find((row) => row.id === scenario);

  const base = {
    scenario,
    knowledgeRefs: [] as string[],
    ownerTask: null as string | null,
    delayHeadline: delay.headline,
    delayDetail: delay.detail,
    limitation: contract?.limit ?? "",
    tone: guidance.tone,
  };

  if (scenario === "opt_out") {
    return {
      ...base,
      title: "Do not message",
      keepAutomation: false,
      why: "This lead opted out. Joe stays off.",
      reply: null,
      replyLabel: "No reply",
    };
  }

  if (scenario === "human_required") {
    return {
      ...base,
      title: "A person needs to reply",
      keepAutomation: false,
      why: "Complaints, refunds, discounts, and requests for a person are outside Joe's answers.",
      reply: `Thanks ${name}. A person on the Joseph Mews team will pick this up. I won't guess a discount or a refund from here.`,
      replyLabel: "Hand to a person",
    };
  }

  if (scenario === "cancellation") {
    const linked = webinarsForLead(input.lead, input.webinars, text);
    const subject =
      linked.length === 1
        ? webinarLabel(linked[0]!)
        : input.lead.bookingState !== "none"
          ? "the consultation"
          : "that booking";
    return {
      ...base,
      title: "Cancellation requested — not completed",
      keepAutomation: true,
      why: `${owner} has to action this. The chat only acknowledges the request.`,
      reply: `Thanks ${name}. I've noted your request to cancel ${subject}. It is not cancelled yet — ${owner} still needs to action it, and I'll confirm once they have.`,
      replyLabel: "Acknowledge cancel request",
      ownerTask: `Route the cancellation of ${subject} to ${owner}. Do not mark it done.`,
    };
  }

  if (scenario === "webinar") {
    const linked = webinarsForLead(input.lead, input.webinars, text);
    if (linked.length === 1) {
      return {
        ...base,
        title: "Confirm this webinar",
        keepAutomation: true,
        why: "The registration on the lead matches one webinar. Name that event, not a generic confirmation.",
        reply: `You're registered for ${webinarLabel(linked[0]!)}. That's the session on your record — tell me if you meant a different one.`,
        replyLabel: "Confirm this webinar",
      };
    }
    if (linked.length > 1) {
      const names = linked
        .slice(0, 3)
        .map((webinar) => webinar.title)
        .join(", ");
      return {
        ...base,
        title: "Which webinar?",
        keepAutomation: true,
        why: "More than one webinar is on this lead. A generic confirmation would name the wrong event.",
        reply: `I can see more than one webinar on your record (${names}). Which one should I confirm? I won't mark a different session as registered.`,
        replyLabel: "Ask which webinar",
      };
    }
    return {
      ...base,
      title: "No webinar on this lead",
      keepAutomation: true,
      why: "Nothing on the webinar record ties this lead to an event.",
      reply: `Thanks ${name}. I won't confirm a webinar registration until the specific session is on your record. Which webinar did you register for?`,
      replyLabel: "Ask for the webinar",
    };
  }

  if (scenario === "rental") {
    return {
      ...base,
      title: "Rental enquiry — not a purchase",
      keepAutomation: true,
      why: "This is a lettings request. Joe should not qualify them as a buyer or hand the chat off as a sale.",
      reply: `Thanks ${name}. Joseph Mews sells investment property — we don't arrange rentals or lettings. If you want to buy an investment, I can help with that. A home to rent sits outside this service.`,
      replyLabel: "Rental, not a sale",
    };
  }

  if (scenario === "company_property") {
    const cited = citeKnowledge(text, input.documents);
    if (!cited.titles.length) {
      return {
        ...base,
        title: "Answer only from verified notes",
        keepAutomation: true,
        why: "This is a company or property question. Leave Joe on it. An unmatched or unapproved note is not quoted.",
        reply: `Thanks ${name}. I don't have a verified Joseph Mews note for that yet, so I won't guess a price, yield, or date. I can answer once it's in the knowledge base.`,
        replyLabel: "Do not guess",
        knowledgeRefs: [],
      };
    }
    const quoted = cited.titles.map((title) => `"${title}"`).join(" and ");
    if (cited.conflict) {
      return {
        ...base,
        title: "Two approved notes match",
        keepAutomation: true,
        why: "More than one approved note matches. This admin does not have the file body, so it will not choose a figure.",
        reply: `Thanks ${name}. I have more than one approved note for that (${quoted}). I won't choose between them or guess a price, yield, or date. Someone on the team will confirm which note is current.`,
        replyLabel: "Do not choose",
        knowledgeRefs: cited.titles,
        ownerTask: `Resolve the conflict between ${quoted} before anyone quotes a figure.`,
      };
    }
    const source =
      cited.rank === "development"
        ? "the synced property record"
        : "our verified notes";
    return {
      ...base,
      title: "Answer from verified notes",
      keepAutomation: true,
      why: "One approved note matches. A handoff is for when that note does not contain the fact.",
      reply: `Thanks ${name}. I'll answer that from ${source} (${quoted}). I won't quote a price, yield, or completion date that those notes don't state.`,
      replyLabel: "Use verified notes",
      knowledgeRefs: cited.titles,
    };
  }

  if (scenario === "investment_sale") {
    const missing = QUALIFICATION.filter((field) => {
      if (field === "budget") return input.lead.budget == null;
      if (field === "market") return !input.lead.market || input.lead.market === "Undecided";
      if (field === "timeline") return !input.lead.timeline || input.lead.timeline === "Unknown";
      return !input.lead.funding || input.lead.funding === "Unknown";
    });
    const next = missing[0];
    const ask =
      next === "budget"
        ? guidance.budgetAsk
        : next === "market"
          ? guidance.marketAsk
          : next === "timeline"
            ? guidance.timelineAsk
            : next === "funding"
              ? guidance.fundingAsk
              : guidance.meetingOffer;
    return {
      ...base,
      title: "Investment purchase",
      keepAutomation: true,
      why: "This is a sale, not a rental. Joe can keep qualifying without a handoff.",
      reply: `Thanks ${name}. We can look at an investment purchase. ${ask}`,
      replyLabel: "Continue the purchase",
    };
  }

  if (scenario === "qualification" || !text) {
    return {
      ...base,
      scenario: "qualification",
      title: "Qualification is only part of the chat",
      keepAutomation: true,
      why: "Budget, market, timeline, and funding are useful. They are not the whole conversation.",
      reply: fillReviewName(guidance.opener, name),
      replyLabel: "Open the conversation",
    };
  }

  return {
    ...base,
    title: "Keep the conversation open",
    keepAutomation: true,
    why: "This is outside the four qualification questions. Joe should answer it, not hand the chat to a person.",
    reply: `Thanks ${name}. I can keep going from that — you don't have to stick to budget, market, timeline, and funding. What do you want to cover?`,
    replyLabel: "Open-ended reply",
  };
}
