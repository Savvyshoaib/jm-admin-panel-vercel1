import { useState } from "react";
import { Link, useParams } from "wouter";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Copy,
  HandHelping,
  Link2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/admin/EmptyState";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { DemoDataBadge } from "@/components/whatsapp/DemoDataBadge";
import { InteraktPill } from "@/components/whatsapp/InteraktPill";
import { LeadChatThread } from "@/components/whatsapp/LeadChatThread";
import { LeadStatusBadge } from "@/components/whatsapp/LeadStatusBadge";
import {
  INTERAKT_CONNECTED,
  exceptionsForLead,
  getLeadById,
  getMessagesForLead,
  knownMissingAnswers,
  leadInitials,
  leadRecentEvents,
  type InterestLevel,
  type WhatsAppLead,
} from "@/data/whatsappWorkerMock";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

function copyText(label: string, value: string) {
  void navigator.clipboard.writeText(value).then(
    () => toast.success(`${label} copied`),
    () => toast.error(`Could not copy ${label.toLowerCase()}`),
  );
}

function recommendedAction(lead: WhatsAppLead): {
  title: string;
  detail: string;
  cta: string;
} {
  if (lead.optedOut) {
    return {
      title: "Do not message on WhatsApp",
      detail: "This lead opted out. Keep the record for CRM only — no resume.",
      cta: "Open lead pool",
    };
  }
  if (lead.bookingState === "invalid_link") {
    return {
      title: "Correct invalid booking link",
      detail: lead.bookingEvidence ?? "Booking link failed. Use authorised correction.",
      cta: "Fix booking link",
    };
  }
  if (lead.ownerStatus === "missing" || lead.ownerStatus === "ambiguous") {
    return {
      title: "Resolve owner routing",
      detail: `Owner is ${lead.ownerStatus}. Assign a single authorised owner before outreach.`,
      cta: "Assign owner",
    };
  }
  if (lead.handoffState === "pending" || lead.status === "Human Handoff") {
    return {
      title: "Accept the handoff",
      detail: "Automation is paused. Resume only if you are authorised.",
      cta: "Accept handoff",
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
      title: "Await booking — do not mark booked",
      detail: "Link sent is not verified booked. Wait for calendar evidence.",
      cta: "View booking evidence",
    };
  }
  if (lead.status === "Awaiting Booking" || lead.bookingState === "awaiting") {
    return {
      title: "Awaiting verified booking",
      detail: "Link opened; calendar not confirmed. Keep distinct from verified booked.",
      cta: "Check calendar",
    };
  }
  if (lead.status === "Verified Booked" || lead.bookingState === "verified") {
    return {
      title: "Verified booked",
      detail: lead.bookingEvidence ?? "Consultation confirmed with evidence.",
      cta: "Open profile notes",
    };
  }
  if (lead.status === "High Intent" || lead.readiness === "Ready Now") {
    return {
      title: "Push toward consultation",
      detail: `Interest is ${lead.interest.toLowerCase()}. Share ${lead.assignedRep}'s booking path — mark link sent only after send.`,
      cta: "Follow up now",
    };
  }
  if (lead.status === "Not Contacted" || lead.status === "New") {
    return {
      title: "Start qualification",
      detail: "No outreach yet. Send the approved opener and skip questions already known.",
      cta: "Mark contacted",
    };
  }
  if (lead.status === "No Response") {
    return {
      title: "Nurture, don't chase",
      detail: "No reply after the first opener. Keep on a light cadence until they re-engage.",
      cta: "Move to nurture",
    };
  }
  return {
    title: "Continue qualification",
    detail: lead.conversationSummary,
    cta: "Follow up",
  };
}

function interestTone(level: InterestLevel) {
  if (level === "High") return "text-primary";
  if (level === "Low") return "text-muted-foreground";
  return "text-foreground";
}

function Field({
  label,
  value,
  hint,
  missing,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  missing?: boolean;
}) {
  return (
    <div className="min-w-0 space-y-1">
      <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
        {missing ? " · missing" : ""}
      </p>
      <div
        className={cn(
          "text-sm font-medium",
          missing ? "text-muted-foreground italic" : "text-foreground",
        )}
      >
        {value || "—"}
      </div>
      {hint ? <p className="text-[11px] text-muted-foreground">{hint}</p> : null}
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
  const lead = params.id ? getLeadById(params.id) : undefined;
  const [chatOpen, setChatOpen] = useState(false);
  const [resumed, setResumed] = useState(false);

  if (!lead) {
    return (
      <EmptyState
        title="Lead not found"
        description="This lead is not in the demo pool."
        action={
          <Button asChild className="rounded-xl">
            <Link href="/whatsapp/leads">Back to leads</Link>
          </Button>
        }
      />
    );
  }

  const action = recommendedAction(lead);
  const messages = getMessagesForLead(lead.id);
  const budget =
    lead.budget != null ? formatCurrency(lead.budget) : "Budget TBC";
  const paused =
    (lead.handoffRequested || lead.optedOut || lead.handoffState === "pending") &&
    !resumed;
  const answers = knownMissingAnswers(lead);
  const exceptions = exceptionsForLead(lead.id);
  const events = leadRecentEvents[lead.id] ?? [];
  const automationPaused =
    !resumed &&
    (lead.handoffRequested ||
      lead.handoffState === "pending" ||
      lead.handoffState === "failed" ||
      lead.optedOut);

  const onPrimary = () => {
    if (lead.optedOut) return;
    if (lead.bookingState === "invalid_link" && lead.canResumeAutomation) {
      toast.success("Booking link correction queued (demo — authorised).");
      return;
    }
    if (
      (lead.ownerStatus === "missing" || lead.ownerStatus === "ambiguous") &&
      exceptions.some((e) => e.authorisedCorrection)
    ) {
      toast.success("Owner assignment correction opened (demo).");
      return;
    }
    if (lead.handoffRequested || lead.status === "Human Handoff") {
      if (!lead.canResumeAutomation) {
        toast.error("Resume not authorised for this handoff.");
        return;
      }
      setResumed(true);
      toast.success("Handoff accepted — automation may resume (demo).");
      return;
    }
    toast.success("Follow-up noted (demo — no API call).");
  };

  return (
    <div className="space-y-5">
      <nav
        className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground"
        aria-label="Breadcrumb"
      >
        <Link href="/whatsapp" className="hover:text-foreground">
          WhatsApp
        </Link>
        <span className="opacity-40" aria-hidden>
          /
        </span>
        <Link href="/whatsapp/leads" className="hover:text-foreground">
          Leads
        </Link>
        <span className="opacity-40" aria-hidden>
          /
        </span>
        <span className="text-foreground/80">{lead.name}</span>
        <DemoDataBadge className="ml-2" />
      </nav>

      <section className="glass-panel overflow-hidden rounded-2xl ring-1 ring-white/8">
        <div className="flex flex-col gap-4 p-5 sm:gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 flex-1 items-start gap-4">
            <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-primary/15 font-serif text-lg font-medium text-primary ring-1 ring-primary/25">
              {leadInitials(lead.name)}
            </span>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-serif text-2xl font-medium tracking-tight sm:text-[1.75rem]">
                  {lead.name}
                </h1>
                <LeadStatusBadge status={lead.status} />
                <InteraktPill connected={INTERAKT_CONNECTED} />
              </div>
              <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
                {lead.conversationSummary}
              </p>
              <div className="flex flex-wrap gap-1.5">
                <span className="rounded-lg bg-white/5 px-2 py-1 text-[11px] ring-1 ring-white/10">
                  {lead.market}
                </span>
                <span className="rounded-lg bg-white/5 px-2 py-1 text-[11px] ring-1 ring-white/10">
                  {budget}
                </span>
                <span
                  className={cn(
                    "rounded-lg bg-white/5 px-2 py-1 text-[11px] ring-1 ring-white/10",
                    interestTone(lead.interest),
                  )}
                >
                  {lead.interest} interest
                </span>
                <span className="rounded-lg bg-white/5 px-2 py-1 text-[11px] capitalize ring-1 ring-white/10">
                  {lead.completeness} data
                </span>
                {lead.inbound ? (
                  <span className="rounded-lg bg-primary/10 px-2 py-1 text-[11px] text-primary ring-1 ring-primary/20">
                    Inbound
                  </span>
                ) : null}
                {lead.hasConflict ? (
                  <span className="rounded-lg bg-destructive/15 px-2 py-1 text-[11px] text-destructive ring-1 ring-destructive/25">
                    Conflict
                  </span>
                ) : null}
                {lead.whatsappConsent ? (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-primary/10 px-2 py-1 text-[11px] text-primary ring-1 ring-primary/20">
                    <ShieldCheck className="size-3" />
                    WhatsApp eligible
                  </span>
                ) : (
                  <span className="rounded-lg bg-destructive/15 px-2 py-1 text-[11px] text-destructive ring-1 ring-destructive/25">
                    No WhatsApp consent
                  </span>
                )}
                {lead.optedOut ? (
                  <span className="rounded-lg bg-destructive/15 px-2 py-1 text-[11px] text-destructive ring-1 ring-destructive/25">
                    Opted out
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-nowrap items-center justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 whitespace-nowrap rounded-xl"
              asChild
            >
              <Link href="/whatsapp/leads">
                <ArrowLeft className="size-3.5" />
                Back to leads
              </Link>
            </Button>
            <Button
              size="sm"
              className="shrink-0 whitespace-nowrap rounded-xl"
              disabled={lead.optedOut}
              onClick={onPrimary}
            >
              {paused && !lead.optedOut ? (
                <HandHelping className="size-3.5" />
              ) : (
                <Sparkles className="size-3.5" />
              )}
              {action.cta}
            </Button>
          </div>
        </div>

        <div className="grid gap-px border-t border-white/8 bg-white/5 sm:grid-cols-4">
          <div className="bg-background/40 px-5 py-3">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Owner
            </p>
            <p className="mt-1 truncate text-sm font-medium leading-5">
              {lead.ownerName ?? "Unassigned"} · {lead.ownerStatus.replace(/_/g, " ")}
            </p>
          </div>
          <div className="bg-background/40 px-5 py-3">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Source
            </p>
            <p className="mt-1 truncate text-sm font-medium leading-5">
              {lead.source}
            </p>
          </div>
          <div className="bg-background/40 px-5 py-3">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Last response
            </p>
            <p className="mt-1 truncate text-sm font-medium leading-5">
              {lead.lastResponseAt
                ? formatDateTime(lead.lastResponseAt)
                : "No reply yet"}
            </p>
          </div>
          <div className="bg-background/40 px-5 py-3">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Booking
            </p>
            <p className="mt-1 truncate text-sm font-medium leading-5 capitalize">
              {lead.bookingState.replace(/_/g, " ")}
            </p>
          </div>
        </div>
      </section>

      {automationPaused ? (
        <section
          className={cn(
            "glass-panel space-y-2 rounded-2xl p-4 ring-1",
            lead.optedOut ? "ring-destructive/35" : "ring-amber-500/30",
          )}
          role="status"
        >
          <p className="text-sm font-medium">
            {lead.optedOut
              ? "Opt-out — automation permanently blocked"
              : "Human takeover — automation paused"}
          </p>
          <p className="text-xs text-muted-foreground">
            {lead.optedOut
              ? "Opt-out is non-overridable. No resume or outbound WhatsApp."
              : lead.canResumeAutomation
                ? "Resume only via authorised control below. Link Sent stays distinct from Verified Booked."
                : "Resume is not supported for this lead until owner/link is corrected."}
          </p>
        </section>
      ) : null}

      {exceptions.length > 0 ? (
        <section className="glass-panel space-y-3 rounded-2xl p-5 ring-1 ring-destructive/25">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 text-destructive" />
            <p className="label-eyebrow">Exceptions</p>
          </div>
          <ul className="space-y-2">
            {exceptions.map((ex) => (
              <li
                key={ex.id}
                className="rounded-xl bg-white/4 px-3 py-2.5 ring-1 ring-white/8"
              >
                <p className="text-sm font-medium">{ex.title}</p>
                <p className="text-xs text-muted-foreground">{ex.detail}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Evidence: {ex.evidence}
                  {ex.authorisedCorrection
                    ? " · Authorised correction route available"
                    : " · Resume blocked"}
                </p>
              </li>
            ))}
          </ul>
          <Button variant="outline" size="sm" className="rounded-xl" asChild>
            <Link href="/whatsapp/exceptions">Open exception queue</Link>
          </Button>
        </section>
      ) : null}

      {events.length > 0 ? (
        <section className="glass-panel space-y-3 rounded-2xl p-5 ring-1 ring-white/8">
          <p className="label-eyebrow">Recent event context</p>
          <ul className="space-y-3">
            {events.map((ev) => (
              <li key={ev.id} className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
                <div>
                  <p className="text-sm font-medium">{ev.label}</p>
                  <p className="text-xs text-muted-foreground">{ev.detail}</p>
                </div>
                <p className="text-[11px] text-muted-foreground shrink-0">
                  {formatDateTime(ev.at)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="grid items-start gap-4 xl:grid-cols-12">
        <div className="flex flex-col gap-4 xl:col-span-7">
          <section className="glass-panel space-y-4 rounded-2xl p-5 ring-1 ring-white/8">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="label-eyebrow">Qualification</p>
                <p className="mt-1 text-sm text-muted-foreground">{lead.stage}</p>
              </div>
              <p className="shrink-0 font-serif text-2xl tabular-nums leading-none text-primary">
                {lead.qualificationPct}%
              </p>
            </div>
            <div
              className="h-2 overflow-hidden rounded-full bg-white/8"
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
            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
              <Field label="Market" value={lead.market} />
              <Field
                label="Budget"
                value={budget}
                missing={lead.budget == null}
              />
              <Field
                label="Funding"
                value={lead.funding}
                missing={lead.funding === "Unknown"}
              />
              <Field
                label="Timeline"
                value={lead.timeline}
                missing={lead.timeline === "Unknown"}
              />
              <Field
                label="Locations"
                missing={lead.preferredLocations.length === 0}
                value={
                  lead.preferredLocations.length ? (
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      <MapPin className="size-3.5 text-primary" aria-hidden />
                      {lead.preferredLocations.map((loc) => (
                        <span
                          key={loc}
                          className="rounded-md bg-white/5 px-1.5 py-0.5 text-xs ring-1 ring-white/10"
                        >
                          {loc}
                        </span>
                      ))}
                    </span>
                  ) : (
                    "—"
                  )
                }
              />
              <Field label="Outreach" value={lead.outreachNote} />
            </dl>
          </section>

          <section className="glass-panel space-y-3 rounded-2xl p-5 ring-1 ring-white/8">
            <p className="label-eyebrow">Known vs missing answers</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-medium text-foreground">Known</p>
                <ul className="space-y-1.5">
                  {answers.known.length === 0 ? (
                    <li className="text-sm text-muted-foreground">None yet</li>
                  ) : (
                    answers.known.map((a) => (
                      <li key={a.label} className="text-sm">
                        <span className="text-muted-foreground">{a.label}: </span>
                        {a.value}
                      </li>
                    ))
                  )}
                </ul>
              </div>
              <div>
                <p className="mb-2 text-xs font-medium text-foreground">Missing</p>
                <ul className="space-y-1.5">
                  {answers.missing.length === 0 ? (
                    <li className="text-sm text-muted-foreground">All covered</li>
                  ) : (
                    answers.missing.map((m) => (
                      <li key={m} className="text-sm text-muted-foreground italic">
                        {m}
                      </li>
                    ))
                  )}
                </ul>
              </div>
            </div>
            {lead.hasConflict ? (
              <p className="rounded-xl bg-destructive/10 px-3 py-2 text-xs text-destructive ring-1 ring-destructive/20">
                Conflict: {lead.conflictReason}
              </p>
            ) : null}
          </section>

          <section className="glass-panel space-y-3 rounded-2xl p-5 ring-1 ring-white/8">
            <p className="label-eyebrow">Evidence Joe is using</p>
            <p className="text-sm leading-relaxed text-foreground">
              {lead.profileNotes}
            </p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {lead.conversationSummary}
            </p>
          </section>

          <section className="glass-panel space-y-3 rounded-2xl p-5 ring-1 ring-white/8">
            <p className="label-eyebrow">Contact</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:items-stretch">
              <CopyRow
                icon={Mail}
                label="Email"
                value={lead.email}
                href={`mailto:${lead.email}`}
              />
              <CopyRow
                icon={Phone}
                label="WhatsApp / mobile"
                value={lead.phone}
                href={`tel:${lead.phone}`}
              />
            </div>
          </section>
        </div>

        <div className="flex flex-col gap-4 xl:col-span-5">
          <section
            className={cn(
              "glass-panel space-y-3 rounded-2xl p-5 ring-1",
              paused ? "ring-destructive/30" : "ring-primary/25",
            )}
          >
            <p className="label-eyebrow">Recommended next move</p>
            <h2 className="font-serif text-xl font-medium leading-snug">
              {action.title}
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {action.detail}
            </p>
            <Button
              className="w-full rounded-xl"
              disabled={lead.optedOut}
              onClick={onPrimary}
            >
              {action.cta}
              <ArrowRight className="size-3.5" />
            </Button>
            {lead.canResumeAutomation && !lead.optedOut ? (
              <Button
                variant="outline"
                className="w-full rounded-xl"
                onClick={() => {
                  setResumed(true);
                  toast.success("Authorised resume applied (demo).");
                }}
              >
                Authorised resume automation
              </Button>
            ) : null}
            {!lead.canResumeAutomation &&
            !lead.optedOut &&
            automationPaused ? (
              <p className="text-center text-[11px] text-muted-foreground">
                Resume not supported until exception is corrected.
              </p>
            ) : null}
            {lead.optedOut ? (
              <Button variant="outline" className="w-full rounded-xl" asChild>
                <Link href="/whatsapp/leads">Return to lead pool</Link>
              </Button>
            ) : null}
          </section>

          <section className="glass-panel space-y-4 rounded-2xl p-5 ring-1 ring-white/8">
            <p className="label-eyebrow">Booking & handoff evidence</p>
            <ol className="space-y-3">
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
                  <Link2 className="size-3.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium capitalize">
                    Booking: {lead.bookingState.replace(/_/g, " ")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {lead.bookingEvidence ??
                      "No booking evidence — contacted alone is not booked"}
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/6 text-muted-foreground">
                  <HandHelping className="size-3.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium capitalize">
                    Handoff: {lead.handoffState}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {lead.handoffState === "none"
                      ? "Not requested"
                      : lead.handoffState === "pending"
                        ? "Pending — Joe will not auto-reply"
                        : lead.handoffState === "failed"
                          ? "Failed — correction required"
                          : "Success — human accepted"}
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/6 text-muted-foreground">
                  <UserRound className="size-3.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium capitalize">
                    Owner: {lead.ownerStatus.replace(/_/g, " ")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {lead.ownerName ?? "No owner assigned"}
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/6 text-muted-foreground">
                  <CalendarClock className="size-3.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium">Timestamps</p>
                  <p className="text-xs text-muted-foreground">
                    Contacted:{" "}
                    {lead.lastContactedAt
                      ? formatDateTime(lead.lastContactedAt)
                      : "—"}{" "}
                    · Response:{" "}
                    {lead.lastResponseAt
                      ? formatDateTime(lead.lastResponseAt)
                      : "—"}
                  </p>
                </div>
              </li>
            </ol>
            <Button
              variant="outline"
              className="w-full rounded-xl"
              onClick={() => setChatOpen(true)}
            >
              <MessageCircle className="size-3.5" />
              WhatsApp conversation
            </Button>
          </section>

          <section className="glass-panel grid grid-cols-2 gap-x-4 gap-y-1 rounded-2xl p-5 ring-1 ring-white/8">
            <Field
              label="Consent"
              value={lead.whatsappConsent ? "Yes" : "No"}
              hint="WhatsApp eligibility"
            />
            <Field
              label="Opt-out"
              value={lead.optedOut ? "Yes" : "No"}
              hint="Blocks outbound + resume"
            />
          </section>
        </div>
      </div>

      <Sheet open={chatOpen} onOpenChange={setChatOpen}>
        <SheetContent
          side="right"
          className="w-full gap-0 p-0 sm:max-w-md md:max-w-lg"
        >
          <SheetTitle className="sr-only">
            WhatsApp conversation with {lead.name}
          </SheetTitle>
          <SheetDescription className="sr-only">
            Message history for {lead.name} on {lead.phone}.
          </SheetDescription>
          <LeadChatThread
            lead={lead}
            messages={messages}
            compactHeader
            className="h-full"
          />
        </SheetContent>
      </Sheet>
    </div>
  );
}
