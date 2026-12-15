import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useParams } from "wouter";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  CircleDashed,
  Copy,
  HandHelping,
  Link2,
  Loader2,
  Mail,
  MapPin,
  Phone,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/admin/EmptyState";
import { AgentsPageSkeleton } from "@/components/whatsapp/AgentsPageSkeleton";
import { Button } from "@/components/ui/button";
import { AutomationBadge } from "@/components/whatsapp/AutomationBadge";
import { LeadChatThread } from "@/components/whatsapp/LeadChatThread";
import { LeadStatusBadge } from "@/components/whatsapp/LeadStatusBadge";
import { DateTimePicker } from "@/components/ui/date-time-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import type {
  KnowledgeDocument,
  WhatsAppLead,
  WhatsAppThreadMessage,
  WhatsAppWebinar,
} from "@/data/whatsappWorkerMock";
import { ApiError } from "@/lib/apiClient";
import { formatCurrency } from "@/lib/format";
import { readConversation } from "@/lib/whatsappIntelligence";
import { campaignLink } from "@/lib/whatsappCampaigns";
import { recordExecutionObservation } from "@/lib/whatsappGovernance";
import { addWorkerNote, useReviewGuidance } from "@/lib/whatsappWorkerConfig";
import {
  automationMode,
  formatUkDateTime,
  useNow,
  useReplySla,
} from "@/lib/whatsappOps";
import { cn } from "@/lib/utils";
import {
  bookWhatsAppLead,
  toAwareBookingIso,
  WHATSAPP_BOOKING_REFERENCE_RE,
  fetchKnowledgeDocuments,
  fetchWhatsAppLead,
  fetchWhatsAppLeadMessages,
  fetchWhatsAppWebinars,
  handoffWhatsAppLead,
  leadInitialsFromName,
  leadTeaserText,
  resumeWhatsAppLeadHandoff,
} from "@/services/whatsappApi";
import { useWhatsAppChannelStatus } from "@/services/whatsappChannelStatus";

function copyText(label: string, value: string) {
  void navigator.clipboard.writeText(value).then(
    () => toast.success(`${label} copied`),
    () => toast.error(`Could not copy ${label.toLowerCase()}`),
  );
}

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError
    ? err.message
    : err instanceof Error
      ? err.message
      : fallback;
}

function recommendedAction(lead: WhatsAppLead): {
  title: string;
  detail: string;
  cta: string;
} {
  if (lead.optedOut) {
    return {
      title: "Do not message on WhatsApp",
      detail: "This lead opted out. Keep the record for CRM only - no resume.",
      cta: "Open lead pool",
    };
  }
  if (lead.bookingState === "invalid_link") {
    return {
      title: "Correct invalid booking link",
      detail: lead.bookingEvidence ?? "Booking link failed. Use authorised correction.",
      cta: "Request human handoff",
    };
  }
  if (lead.ownerStatus === "missing" || lead.ownerStatus === "ambiguous") {
    return {
      title: "Resolve owner routing",
      detail: `Owner is ${lead.ownerStatus}. Assign a single authorised owner before outreach.`,
      cta: "Request human handoff",
    };
  }
  if (lead.handoffState === "pending" || lead.status === "Human Handoff") {
    return {
      title: "Accept the handoff",
      detail: "Automation is paused. Resume only if you are authorised.",
      cta: "Resume automation",
    };
  }
  if (lead.handoffState === "failed") {
    return {
      title: "Handoff failed",
      detail: "Retry after owner/link correction. Evidence distinguishes failure from pending.",
      cta: "Retry handoff",
    };
  }
  if (lead.status === "Link Sent" || lead.bookingState === "link_sent") {
    return {
      title: "Await booking - do not mark booked",
      detail: "Link sent is not verified booked. Wait for calendar evidence.",
      cta: "Request human handoff",
    };
  }
  if (lead.status === "Awaiting Booking" || lead.bookingState === "awaiting") {
    return {
      title: "Awaiting verified booking",
      detail: "Link opened; calendar not confirmed. Keep distinct from verified booked.",
      cta: "Request human handoff",
    };
  }
  if (lead.status === "Verified Booked" || lead.bookingState === "verified") {
    return {
      title: "Verified booked",
      detail: lead.bookingEvidence ?? "Consultation confirmed with evidence.",
      cta: "Request human handoff",
    };
  }
  if (lead.status === "High Intent" || lead.readiness === "Ready Now") {
    return {
      title: "Push toward consultation",
      detail: `Interest is ${lead.interest.toLowerCase()}. Share ${lead.assignedRep}'s booking path - mark link sent only after send.`,
      cta: "Request human handoff",
    };
  }
  if (lead.status === "Not Contacted" || lead.status === "New") {
    return {
      title: "Start qualification",
      detail: "No outreach yet. Send the approved opener and skip questions already known.",
      cta: "Request human handoff",
    };
  }
  if (lead.status === "No Response") {
    return {
      title: "Nurture, don't chase",
      detail: "No reply after the first opener. Keep on a light cadence until they re-engage.",
      cta: "Request human handoff",
    };
  }
  return {
    title: "Continue qualification",
    detail: leadTeaserText(lead),
    cta: "Request human handoff",
  };
}

function SideSection({
  title,
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3 border-b border-white/6 py-4 last:border-b-0">
      {title ? (
        <h3 className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          {title}
        </h3>
      ) : null}
      {children}
    </section>
  );
}

function StatusTile({
  label,
  value,
  good,
}: {
  label: string;
  value: string;
  good: boolean;
}) {
  return (
    <div className="rounded-xl bg-white/[0.03] px-3 py-2 ring-1 ring-white/8">
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p
        className={cn(
          "mt-0.5 text-sm font-medium",
          good ? "text-foreground" : "text-destructive",
        )}
      >
        {value}
      </p>
    </div>
  );
}

function CopyRow({
  icon: Icon,
  label,
  value,
  href,
}: {
  icon: typeof Mail;
  label: string;
  value: string;
  href?: string;
}) {
  return (
    <div className="flex h-full items-center gap-3 rounded-xl bg-white/[0.03] px-3 py-2.5 ring-1 ring-white/8">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
        <Icon className="size-3.5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
          {label}
        </p>
        {href ? (
          <a
            href={href}
            className="block truncate text-sm font-medium text-foreground hover:text-primary"
          >
            {value}
          </a>
        ) : (
          <p className="truncate text-sm font-medium">{value}</p>
        )}
      </div>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="size-8 shrink-0 rounded-lg"
        aria-label={`Copy ${label}`}
        onClick={() => copyText(label, value)}
      >
        <Copy className="size-3.5" />
      </Button>
    </div>
  );
}

export function WhatsAppLeadDetailPage() {
  const params = useParams<{ id: string }>();
  const leadId = params.id ?? "";
  const { can } = useAuth();
  const canEditWorker = can("edit", "whatsapp_worker");
  const [guidance] = useReviewGuidance();
  const [lead, setLead] = useState<WhatsAppLead | null>(null);
  const [messages, setMessages] = useState<WhatsAppThreadMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sideTab, setSideTab] = useState("next");
  const [pendingAction, setPendingAction] = useState<
    "handoff" | "resume" | "booking" | null
  >(null);
  const [bookingAt, setBookingAt] = useState("");
  const [bookingReference, setBookingReference] = useState("");
  const [bookingOwner, setBookingOwner] = useState("");
  const [knowledgeDocs, setKnowledgeDocs] = useState<KnowledgeDocument[]>([]);
  const [webinars, setWebinars] = useState<WhatsAppWebinar[]>([]);
  const [contextReady, setContextReady] = useState(false);
  const [slaMinutes] = useReplySla();
  const now = useNow();
  const { status: channel } = useWhatsAppChannelStatus();
  const [noteChange, setNoteChange] = useState("");

  const load = useCallback(async () => {
    if (!leadId) return;
    setLoading(true);
    setError(null);
    try {
      const [leadRes, messagesRes] = await Promise.all([
        fetchWhatsAppLead(leadId),
        fetchWhatsAppLeadMessages(leadId, { limit: 100, offset: 0 }),
      ]);
      setLead(leadRes.lead);
      setMessages(messagesRes.items);
      if (leadRes.lead) {
        setBookingOwner((current) => current || leadRes.lead?.assignedRep || "");
        setBookingAt((current) => {
          if (current) return current;
          const local = new Date();
          local.setMinutes(local.getMinutes() - local.getTimezoneOffset());
          return local.toISOString().slice(0, 16);
        });
      }
    } catch (err) {
      const message = errorMessage(err, "Unable to load WhatsApp lead.");
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [leadId]);

  const refreshLead = useCallback(async () => {
    if (!leadId) return;
    const result = await fetchWhatsAppLead(leadId);
    setLead(result.lead);
  }, [leadId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    setContextReady(false);
    void Promise.all([
      fetchKnowledgeDocuments().catch(() => ({ items: [] as KnowledgeDocument[] })),
      fetchWhatsAppWebinars({ limit: 50, offset: 0 }).catch(() => ({
        items: [] as WhatsAppWebinar[],
      })),
    ]).then(([docs, webinarRes]) => {
      if (cancelled) return;
      setKnowledgeDocs(docs.items);
      setWebinars(webinarRes.items);
      setContextReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [leadId]);

  useEffect(() => {
    const id = lead?.id;
    if (!id) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("chat") !== "1") return;
    const timer = window.setTimeout(() => {
      const el = document.getElementById(`wa-reply-${id}`);
      el?.scrollIntoView({ block: "center" });
      el?.focus();
    }, 80);
    return () => window.clearTimeout(timer);
  }, [lead?.id]);

  const insight = useMemo(
    () =>
      lead
        ? readConversation({
            lead,
            messages,
            documents: knowledgeDocs,
            webinars,
            slaMinutes,
            now,
            channelConnected: channel ? channel.connected : null,
            guidance,
          })
        : null,
    [lead, messages, knowledgeDocs, webinars, slaMinutes, now, channel, guidance],
  );

  const observationMessageId = messages.reduce<string | null>((found, message) => {
    if (message.role === "lead" && message.body.trim()) return message.id;
    return found;
  }, null);

  useEffect(() => {
    if (!lead || !insight || !contextReady) return;
    const message = [...messages]
      .reverse()
      .find((row) => row.role === "lead" && row.body.trim());
    const first = lead.name.trim().split(/\s+/)[0] ?? "";
    recordExecutionObservation({
      leadId: lead.id,
      messageId: message?.id ?? null,
      messageAt: message?.at || null,
      intent: insight.scenario,
      state: automationMode(lead),
      decision: insight.title,
      keepAutomation: insight.keepAutomation,
      knowledgeRefs: insight.knowledgeRefs,
      response: insight.reply,
      redactNames: [lead.name, first],
    });
  }, [
    lead,
    insight,
    messages,
    observationMessageId,
    contextReady,
  ]);

  const action = useMemo(() => (lead ? recommendedAction(lead) : null), [lead]);

  if (loading) {
    return <AgentsPageSkeleton variant="lead-detail" />;
  }

  if (error) {
    return (
      <EmptyState
        title="Could not load lead"
        description={error}
        action={
          <Button className="rounded-xl" onClick={() => void load()}>
            Retry
          </Button>
        }
      />
    );
  }

  if (!lead || !action) {
    return (
      <EmptyState
        title="Lead not found"
        description="This lead was not returned by the WhatsApp API."
        action={
          <Button asChild className="rounded-xl">
            <Link href="/whatsapp/leads">Back to leads</Link>
          </Button>
        }
      />
    );
  }

  const budget =
    lead.budget != null ? formatCurrency(lead.budget) : "Budget TBC";
  const mode = automationMode(lead);
  const automationPaused =
    lead.handoffRequested ||
    lead.handoffState === "pending" ||
    lead.handoffState === "failed" ||
    lead.status === "Human Handoff" ||
    lead.optedOut;
  const hasBlockingException =
    lead.ownerStatus === "missing" ||
    lead.ownerStatus === "ambiguous" ||
    lead.bookingState === "invalid_link";
  // Resume after handoff unless opted out / hard exception. Prefer API flag when true.
  const canResume =
    automationPaused &&
    !lead.optedOut &&
    (lead.canResumeAutomation ||
      ((lead.handoffState === "pending" ||
        lead.status === "Human Handoff" ||
        lead.handoffRequested) &&
        !hasBlockingException));
  const isMutating = pendingAction != null;

  const requestHandoff = async () => {
    if (lead.optedOut) return;
    setPendingAction("handoff");
    try {
      const result = await handoffWhatsAppLead(
        lead.id,
        insight?.title || action.title,
      );
      toast.success(result.message);
      if (result.lead) setLead(result.lead);
      await refreshLead();
    } catch (err) {
      toast.error(errorMessage(err, "Unable to request handoff."));
    } finally {
      setPendingAction(null);
    }
  };

  const resumeHandoff = async () => {
    if (!canResume) {
      toast.error("Resume is not authorised for this handoff.");
      return;
    }
    setPendingAction("resume");
    try {
      const result = await resumeWhatsAppLeadHandoff(lead.id);
      toast.success(result.message);
      if (result.lead) setLead(result.lead);
      await refreshLead();
    } catch (err) {
      toast.error(errorMessage(err, "Unable to resume automation."));
    } finally {
      setPendingAction(null);
    }
  };

  const recordBooking = async () => {
    const reference = bookingReference.trim();
    if (!bookingAt) {
      toast.error("Booked at is required.");
      return;
    }
    if (!reference) {
      toast.error("Reference is required (e.g. cal-evt-123).");
      return;
    }
    if (!WHATSAPP_BOOKING_REFERENCE_RE.test(reference)) {
      toast.error(
        "Reference must use only letters, digits, and . _ : - (no spaces).",
      );
      return;
    }
    const bookedAt = toAwareBookingIso(bookingAt);
    if (!bookedAt) {
      toast.error("Booked at must be a valid date and time.");
      return;
    }
    if (new Date(bookedAt).getTime() > Date.now() + 60_000) {
      toast.error(
        "Booked at is when they booked — use now/past, not the meeting time.",
      );
      return;
    }
    setPendingAction("booking");
    try {
      const result = await bookWhatsAppLead(lead.id, {
        bookedAt,
        reference,
        owner: bookingOwner.trim() || undefined,
      });
      toast.success(result.message);
      if (result.lead) setLead(result.lead);
      await refreshLead();
    } catch (err) {
      toast.error(errorMessage(err, "Unable to record booking."));
    } finally {
      setPendingAction(null);
    }
  };

  const campaign = campaignLink(lead, webinars);
  const campaignHref =
    campaign.href ??
    `/whatsapp/campaigns?campaign=${encodeURIComponent(campaign.key)}`;

  const attention: { title: string; detail: string }[] = [];
  if (lead.optedOut) {
    attention.push({
      title: "Opt-out",
      detail: "No reply, and Joe cannot be handed this chat.",
    });
  }
  if (lead.ownerStatus === "missing" || lead.ownerStatus === "ambiguous") {
    attention.push({
      title: `Owner ${lead.ownerStatus.replace(/_/g, " ")}`,
      detail: lead.conflictReason || "Assign one owner before outreach.",
    });
  }
  if (lead.bookingState === "invalid_link") {
    attention.push({
      title: "Invalid booking link",
      detail: lead.bookingEvidence || "The booking link needs a correction.",
    });
  }
  if (lead.handoffState === "failed") {
    attention.push({
      title: "Handoff failed",
      detail: "Retry after the owner or link is corrected.",
    });
  }
  if (lead.hasConflict) {
    attention.push({
      title: "Routing conflict",
      detail: lead.conflictReason || "This lead has a routing conflict.",
    });
  }
  const inControl = mode === "human" || mode === "paused";

  const qualification: { label: string; value: ReactNode; known: boolean }[] = [
    {
      label: "Market",
      value: lead.market || "-",
      known: Boolean(lead.market) && lead.market !== "Undecided",
    },
    { label: "Budget", value: budget, known: lead.budget != null },
    {
      label: "Funding",
      value: lead.funding || "-",
      known: Boolean(lead.funding) && lead.funding !== "Unknown",
    },
    {
      label: "Timeline",
      value: lead.timeline || "-",
      known: Boolean(lead.timeline) && lead.timeline !== "Unknown",
    },
    {
      label: "Locations",
      value: lead.preferredLocations.length ? (
        <span className="inline-flex flex-wrap justify-end gap-1">
          {lead.preferredLocations.map((loc) => (
            <span
              key={loc}
              className="inline-flex items-center gap-1 rounded-md bg-white/5 px-1.5 py-0.5 text-xs ring-1 ring-white/10"
            >
              <MapPin className="size-3 text-primary" aria-hidden />
              {loc}
            </span>
          ))}
        </span>
      ) : (
        "-"
      ),
      known: lead.preferredLocations.length > 0,
    },
    {
      label: "Readiness",
      value: lead.readiness,
      known: lead.readiness !== "Unknown",
    },
    {
      label: "Interest",
      value: lead.interest,
      known: lead.interest !== "Unknown",
    },
  ];

  const timeline: {
    icon: typeof Mail;
    title: string;
    detail: string;
    tone: "primary" | "muted";
  }[] = [
    {
      icon: Link2,
      title: `Booking · ${lead.bookingState.replace(/_/g, " ")}`,
      detail:
        lead.bookingEvidence ?? "No booking evidence. Contacted alone is not booked.",
      tone: lead.bookingState === "verified" ? "primary" : "muted",
    },
    {
      icon: HandHelping,
      title: `Handoff · ${lead.handoffState}`,
      detail:
        lead.handoffState === "none"
          ? "Not requested"
          : lead.handoffState === "pending"
            ? "Pending. Joe will not auto-reply."
            : lead.handoffState === "failed"
              ? "Failed. Correction required."
              : "A person accepted the chat.",
      tone: lead.handoffState === "pending" ? "primary" : "muted",
    },
    {
      icon: UserRound,
      title: `Owner · ${lead.ownerStatus.replace(/_/g, " ")}`,
      detail: lead.ownerName ?? "No owner assigned",
      tone: "muted",
    },
    {
      icon: CalendarClock,
      title: "Last activity",
      detail: `Contacted ${
        lead.lastContactedAt ? formatUkDateTime(lead.lastContactedAt) : "-"
      } · Reply ${
        lead.lastResponseAt ? formatUkDateTime(lead.lastResponseAt) : "-"
      }`,
      tone: "muted",
    },
  ];

  return (
    <div className="flex flex-col gap-3 lg:min-h-0 lg:flex-1 lg:overflow-hidden">
      <header className="glass-panel flex shrink-0 flex-wrap items-center gap-3 rounded-2xl px-3 py-2.5 ring-1 ring-white/8 sm:px-4">
        <Button
          variant="ghost"
          size="icon"
          className="size-8 shrink-0 rounded-xl text-muted-foreground"
          aria-label="Back to leads"
          asChild
        >
          <Link href="/whatsapp/leads">
            <ArrowLeft className="size-4" />
          </Link>
        </Button>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/12 text-xs font-semibold text-primary ring-1 ring-primary/20">
          {leadInitialsFromName(lead.name)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h1 className="min-w-0 truncate font-serif text-xl font-medium tracking-tight">
              {lead.name}
            </h1>
            <LeadStatusBadge status={lead.status} />
            <AutomationBadge mode={mode} />
          </div>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {lead.phone || "No phone"} · {lead.ownerName ?? "Unassigned"} ·{" "}
            {lead.market} · {budget} ·{" "}
            <Link href={campaignHref} className="hover:text-primary">
              {campaign.label}
            </Link>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {lead.phone ? (
            <Button
              variant="ghost"
              size="icon"
              className="size-8 rounded-xl text-muted-foreground"
              aria-label="Copy phone"
              title="Copy phone"
              onClick={() => copyText("Phone", lead.phone)}
            >
              <Phone className="size-3.5" />
            </Button>
          ) : null}
          {lead.email ? (
            <Button
              variant="ghost"
              size="icon"
              className="size-8 rounded-xl text-muted-foreground"
              aria-label="Copy email"
              title="Copy email"
              onClick={() => copyText("Email", lead.email)}
            >
              <Mail className="size-3.5" />
            </Button>
          ) : null}
        </div>
      </header>

      {attention.length > 0 ? (
        <ul className="flex shrink-0 flex-col gap-1.5" role="status">
          {attention.map((item) => (
            <li
              key={item.title}
              className="flex items-start gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-950 ring-1 ring-amber-500/25 dark:text-amber-100"
            >
              <AlertTriangle className="mt-px size-3.5 shrink-0" aria-hidden />
              <span>
                <span className="font-medium">{item.title}.</span> {item.detail}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="grid min-h-0 flex-1 items-stretch gap-3 lg:grid-cols-[minmax(0,1fr)_22rem] lg:overflow-hidden">
        <div className="flex min-h-0 flex-col">
          <LeadChatThread
            lead={lead}
            messages={messages}
            live
            active
            allowResume={canResume}
            automationPending={
              pendingAction === "handoff" || pendingAction === "resume"
            }
            className="h-[70vh] min-h-[28rem] lg:h-full lg:min-h-0 lg:max-h-full"
            onMessagesChange={setMessages}
            guidance={insight}
            onPauseJoe={() => void requestHandoff()}
            onHandBack={() => void resumeHandoff()}
            onConversationUpdated={() => void refreshLead()}
          />
        </div>

        <aside className="glass-panel flex min-h-0 flex-col overflow-hidden rounded-2xl ring-1 ring-white/8">
          <Tabs
            value={sideTab}
            onValueChange={setSideTab}
            className="flex min-h-0 flex-1 flex-col gap-0"
          >
            <div className="shrink-0 border-b border-white/8 p-2">
              <TabsList className="[&_[data-slot=tabs-list]]:h-9 [&_[data-slot=tabs-list]]:w-full [&_[data-slot=tabs-list]]:bg-transparent">
                <TabsTrigger value="next" className="h-7 flex-1 text-xs">
                  Next step
                </TabsTrigger>
                <TabsTrigger value="profile" className="h-7 flex-1 text-xs">
                  Profile
                </TabsTrigger>
                <TabsTrigger value="booking" className="h-7 flex-1 text-xs">
                  Booking
                </TabsTrigger>
              </TabsList>
            </div>

            <TabsContent
              value="next"
              className="jm-scroll mt-0 px-4 lg:min-h-0 lg:overflow-y-auto lg:overscroll-y-contain"
            >
              <SideSection>
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "size-1.5 rounded-full",
                      lead.optedOut
                        ? "bg-destructive"
                        : inControl
                          ? "bg-amber-500"
                          : insight?.keepAutomation
                            ? "bg-emerald-500"
                            : "bg-primary",
                    )}
                    aria-hidden
                  />
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    {inControl
                      ? "You're in control"
                      : insight?.keepAutomation
                        ? "Joe can handle this"
                        : "Needs a person"}
                  </p>
                </div>
                <h2 className="font-serif text-lg font-medium leading-snug">
                  {insight?.title ?? action.title}
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {inControl
                    ? "Joe is paused. Use the suggestion in the chat, then hand the conversation back when you are done."
                    : insight?.why ?? action.detail}
                </p>
                {insight?.ownerTask ? (
                  <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-950 ring-1 ring-amber-500/30 dark:text-amber-100">
                    {insight.ownerTask}
                  </p>
                ) : null}
                {insight?.limitation ? (
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {insight.limitation}
                  </p>
                ) : null}
                {insight?.knowledgeRefs.length ? (
                  <div className="flex flex-wrap gap-1.5">
                    {insight.knowledgeRefs.map((ref) => (
                      <span
                        key={ref}
                        className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-[11px] text-primary ring-1 ring-primary/20"
                      >
                        <BookOpen className="size-3" aria-hidden />
                        {ref}
                      </span>
                    ))}
                  </div>
                ) : null}
                {!canResume && !lead.optedOut && automationPaused ? (
                  <p className="text-[11px] text-muted-foreground">
                    {hasBlockingException
                      ? "Hand-back stays off until the owner or booking link is corrected."
                      : lead.handoffState === "failed"
                        ? "Handoff failed. Retry after the correction."
                        : "Hand-back is not authorised for this lead yet."}
                  </p>
                ) : null}
              </SideSection>

              {canEditWorker && insight ? (
                <SideSection title="Outcome note">
                  <Textarea
                    id={`wa-worker-note-${lead.id}`}
                    aria-label="Change for the worker"
                    className="min-h-20 rounded-xl text-sm"
                    placeholder="What should change in the rules, knowledge, or review guidance?"
                    value={noteChange}
                    onChange={(event) => setNoteChange(event.target.value)}
                  />
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] text-muted-foreground">
                      Kept here until Pulse is connected.
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      className="shrink-0 rounded-xl"
                      disabled={!noteChange.trim()}
                      onClick={() => {
                        const change = noteChange.trim();
                        if (!change) return;
                        addWorkerNote({
                          leadId: lead.id,
                          leadName: lead.name,
                          scenario: insight.title,
                          observation: insight.why,
                          change,
                        });
                        setNoteChange("");
                        toast.success(
                          "Saved for worker review. Joe's automatic replies are unchanged.",
                        );
                      }}
                    >
                      Save note
                    </Button>
                  </div>
                </SideSection>
              ) : null}

              {lead.optedOut ? (
                <SideSection title="After the call">
                  <Button variant="outline" className="w-full rounded-xl" asChild>
                    <Link href="/whatsapp/leads">Return to lead pool</Link>
                  </Button>
                </SideSection>
              ) : null}
            </TabsContent>

            <TabsContent
              value="profile"
              className="jm-scroll mt-0 px-4 lg:min-h-0 lg:overflow-y-auto lg:overscroll-y-contain"
            >
              <SideSection title="Qualification">
                <div className="flex items-end justify-between gap-3">
                  <p className="text-sm text-muted-foreground">{lead.stage}</p>
                  <p className="font-serif text-2xl tabular-nums leading-none text-primary">
                    {lead.qualificationPct}%
                  </p>
                </div>
                <div
                  className="h-1.5 overflow-hidden rounded-full bg-white/8"
                  role="progressbar"
                  aria-valuenow={lead.qualificationPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Qualification progress"
                >
                  <div
                    className="h-full rounded-full bg-primary transition-[width] duration-700"
                    style={{ width: `${Math.min(100, lead.qualificationPct)}%` }}
                  />
                </div>
                <dl className="divide-y divide-white/6">
                  {qualification.map((row) => (
                    <div
                      key={row.label}
                      className="flex items-start justify-between gap-3 py-2"
                    >
                      <dt className="flex items-center gap-2 text-xs text-muted-foreground">
                        {row.known ? (
                          <CheckCircle2 className="size-3.5 text-primary" aria-hidden />
                        ) : (
                          <CircleDashed className="size-3.5" aria-hidden />
                        )}
                        {row.label}
                      </dt>
                      <dd
                        className={cn(
                          "min-w-0 text-right text-sm",
                          row.known ? "text-foreground" : "italic text-muted-foreground",
                        )}
                      >
                        {row.known ? row.value : "Missing"}
                      </dd>
                    </div>
                  ))}
                </dl>
              </SideSection>

              <SideSection title="Contact">
                <CopyRow
                  icon={Mail}
                  label="Email"
                  value={lead.email || "No email"}
                  href={lead.email ? `mailto:${lead.email}` : undefined}
                />
                <CopyRow
                  icon={Phone}
                  label="WhatsApp / mobile"
                  value={lead.phone || "No phone"}
                  href={lead.phone ? `tel:${lead.phone}` : undefined}
                />
                <div className="grid grid-cols-2 gap-2">
                  <StatusTile
                    label="WhatsApp consent"
                    value={lead.whatsappConsent ? "Yes" : "No"}
                    good={lead.whatsappConsent}
                  />
                  <StatusTile
                    label="Opt-out"
                    value={lead.optedOut ? "Yes" : "No"}
                    good={!lead.optedOut}
                  />
                </div>
              </SideSection>

              <SideSection title="Notes Joe is using">
                <p className="text-sm leading-relaxed text-foreground">
                  {lead.profileNotes.trim() || "No profile notes yet."}
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {leadTeaserText(lead)}
                </p>
              </SideSection>
            </TabsContent>

            <TabsContent
              value="booking"
              className="jm-scroll mt-0 px-4 lg:min-h-0 lg:overflow-y-auto lg:overscroll-y-contain"
            >
              <SideSection title="Status">
                <ol className="space-y-3">
                  {timeline.map((item) => (
                    <li key={item.title} className="flex items-start gap-3">
                      <span
                        className={cn(
                          "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg",
                          item.tone === "primary"
                            ? "bg-primary/12 text-primary"
                            : "bg-white/6 text-muted-foreground",
                        )}
                      >
                        <item.icon className="size-3.5" aria-hidden />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium capitalize">{item.title}</p>
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          {item.detail}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
                <p className="text-[11px] text-muted-foreground">Times are UK (London).</p>
              </SideSection>

              <SideSection title="Record booking">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Booked at is when they booked, not the meeting time. Future
                  times are rejected.
                </p>
                <div className="space-y-1.5">
                  <Label htmlFor="booking-at" className="text-xs">
                    Booked at
                  </Label>
                  <DateTimePicker
                    id="booking-at"
                    value={bookingAt}
                    onChange={setBookingAt}
                    placeholder="When they booked"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="booking-ref" className="text-xs">
                    Reference
                  </Label>
                  <Input
                    id="booking-ref"
                    className="rounded-xl"
                    placeholder="cal-evt-123"
                    value={bookingReference}
                    onChange={(e) => setBookingReference(e.target.value)}
                    required
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Letters, digits, and . _ : - only.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="booking-owner" className="text-xs">
                    Owner
                  </Label>
                  <Input
                    id="booking-owner"
                    className="rounded-xl"
                    placeholder={lead.assignedRep}
                    value={bookingOwner}
                    onChange={(e) => setBookingOwner(e.target.value)}
                  />
                </div>
                <Button
                  className="w-full rounded-xl"
                  disabled={isMutating || lead.optedOut}
                  onClick={() => void recordBooking()}
                >
                  {pendingAction === "booking" ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <CalendarClock className="size-3.5" />
                  )}
                  {pendingAction === "booking" ? "Saving…" : "Save booking"}
                </Button>
              </SideSection>
            </TabsContent>
          </Tabs>
        </aside>
      </div>
    </div>
  );
}
