import { useMemo, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { ArrowLeft, CalendarClock, CheckCircle2, Rocket } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/admin/EmptyState";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { AudiencePreview } from "@/components/whatsapp/AudiencePreview";
import { DemoDataBadge } from "@/components/whatsapp/DemoDataBadge";
import { InteraktPill } from "@/components/whatsapp/InteraktPill";
import {
  ChartCard,
  DualSeriesChart,
} from "@/components/whatsapp/WorkerCharts";
import {
  CampaignStatusBadge,
  LeadStatusBadge,
} from "@/components/whatsapp/LeadStatusBadge";
import { MetricCard } from "@/components/whatsapp/MetricCard";
import {
  INTERAKT_CONNECTED,
  getWebinarById,
  messageTemplates,
  type CampaignStatus,
  whatsappLeads,
  withWebinarContext,
} from "@/data/whatsappWorkerMock";
import { formatDateTime } from "@/lib/format";

export function WhatsAppWebinarNewPage() {
  const [, setLocation] = useLocation();
  const [title, setTitle] = useState("");
  const [market, setMarket] = useState("UK");
  const [mode, setMode] = useState("Manual");
  const [description, setDescription] = useState("");
  const [scheduledAt, setScheduledAt] = useState("2026-10-20T18:00");
  const [url, setUrl] = useState("https://events.josephmews.com/");
  const [templateId, setTemplateId] = useState("tpl-webinar");
  const [relevanceApproved, setRelevanceApproved] = useState(false);

  const template = messageTemplates.find((t) => t.id === templateId);

  const suggested = useMemo(
    () => [
      `Market focus: ${market}`,
      "Interest: High or Medium",
      "WhatsApp consent: yes",
      "Status not Opted Out",
    ],
    [market],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="New webinar context"
        description="Capture webinar fields and review relevance. Outreach only after relevance scope is approved — not a campaign builder."
        breadcrumbs={[
          { label: "WhatsApp", href: "/whatsapp" },
          { label: "Webinars", href: "/whatsapp/webinars" },
          { label: "New" },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <DemoDataBadge />
            <Button variant="outline" size="sm" className="rounded-xl" asChild>
              <Link href="/whatsapp/webinars">
                <ArrowLeft className="size-3.5" />
                Cancel
              </Link>
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="glass-panel space-y-4 rounded-2xl p-5 ring-1 ring-white/8">
          <div className="space-y-2">
            <Label htmlFor="web-title">Title</Label>
            <Input
              id="web-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Manchester Yield Briefing"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Market / location</Label>
              <Select value={market} onValueChange={setMarket}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="UK">UK</SelectItem>
                  <SelectItem value="UAE">UAE</SelectItem>
                  <SelectItem value="UK + UAE">UK + UAE</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Outreach mode</Label>
              <Select value={mode} onValueChange={setMode}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Manual">Manual</SelectItem>
                  <SelectItem value="Automatic">Automatic</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="web-when">Date / time</Label>
            <Input
              id="web-when"
              type="datetime-local"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="web-url">Webinar URL</Label>
            <Input
              id="web-url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://…"
            />
          </div>
          <div className="space-y-2">
            <Label>Approved template</Label>
            <Select value={templateId} onValueChange={setTemplateId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {messageTemplates
                  .filter((t) => t.approved)
                  .map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            <div className="rounded-xl bg-white/4 p-3 text-sm text-muted-foreground ring-1 ring-white/8">
              {template?.preview}
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="web-desc">Description</Label>
            <Textarea
              id="web-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              placeholder="What this session covers…"
            />
          </div>
          <label className="flex items-start gap-3 rounded-xl bg-white/4 p-3 text-sm ring-1 ring-white/8">
            <input
              type="checkbox"
              className="mt-1"
              checked={relevanceApproved}
              onChange={(e) => setRelevanceApproved(e.target.checked)}
            />
            <span>
              <span className="font-medium text-foreground">
                Approve relevance scope
              </span>
              <span className="mt-0.5 block text-muted-foreground">
                Required before any outreach action. Unapproved = save draft
                only.
              </span>
            </span>
          </label>
          <div className="flex flex-wrap gap-2">
            <Button
              className="rounded-xl"
              onClick={() => {
                toast.success("Draft saved (demo — no API call).");
                setLocation("/whatsapp/webinars");
              }}
            >
              Save draft
            </Button>
            <Button
              variant="outline"
              className="rounded-xl"
              disabled={!relevanceApproved}
              onClick={() => {
                if (!relevanceApproved) {
                  toast.error("Approve relevance scope before scheduling.");
                  return;
                }
                toast.success("Outreach scheduled (demo — relevance approved).");
              }}
            >
              <CalendarClock className="size-3.5" />
              Schedule outreach
            </Button>
          </div>
        </section>

        <div className="space-y-4">
          <section className="glass-panel space-y-3 rounded-2xl p-5 ring-1 ring-white/8">
            <p className="label-eyebrow">Smart audience matching</p>
            <p className="text-sm text-muted-foreground">
              Suggested criteria from webinar details:
            </p>
            <ul className="space-y-2">
              {suggested.map((c) => (
                <li
                  key={c}
                  className="rounded-xl bg-white/4 px-3 py-2 text-sm ring-1 ring-white/8"
                >
                  {c}
                </li>
              ))}
            </ul>
          </section>
          <AudiencePreview
            data={{
              total: whatsappLeads.length,
              matching: 5,
              whatsappEligible: 4,
              excludedNoConsent: 0,
              optedOut: 1,
              finalAudience: 4,
            }}
            viewLeadsHref="/whatsapp/leads"
          />
        </div>
      </div>
    </div>
  );
}

export function WhatsAppWebinarDetailPage() {
  const params = useParams<{ id: string }>();
  const base = params.id ? getWebinarById(params.id) : undefined;
  const [approved, setApproved] = useState(base?.relevanceApproved ?? false);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(base?.title ?? "");
  const [description, setDescription] = useState(base?.description ?? "");
  const [url, setUrl] = useState(base?.url ?? "");
  const [market, setMarket] = useState(base?.market ?? "UK");

  if (!base) {
    return (
      <EmptyState
        title="Webinar not found"
        description="This campaign is not in the demo set."
        action={
          <Button asChild className="rounded-xl">
            <Link href="/whatsapp/webinars">Back to webinars</Link>
          </Button>
        }
      />
    );
  }

  const webinar = withWebinarContext({
    ...base,
    title: title || base.title,
    description: description || base.description,
    url: url || base.url,
    market,
    relevanceApproved: approved,
  });

  const relevantLeads = whatsappLeads.filter((l) =>
    webinar.relevantLeadIds.includes(l.id),
  );
  const eligibleLeads = relevantLeads.filter(
    (l) => l.whatsappConsent && !l.optedOut,
  );
  const zeroMatch = relevantLeads.length === 0;
  const allIneligible =
    relevantLeads.length > 0 && eligibleLeads.length === 0;
  const canOutreach =
    approved &&
    !zeroMatch &&
    !allIneligible &&
    (webinar.status === "Draft" || webinar.status === "Scheduled");

  return (
    <div className="space-y-6">
      <PageHeader
        title={webinar.title}
        description={webinar.description}
        breadcrumbs={[
          { label: "WhatsApp", href: "/whatsapp" },
          { label: "Webinars", href: "/whatsapp/webinars" },
          { label: webinar.title },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <DemoDataBadge />
            <InteraktPill connected={INTERAKT_CONNECTED} />
            <CampaignStatusBadge status={webinar.status} />
            <Button
              variant="outline"
              size="sm"
              className="rounded-xl"
              onClick={() => setEditing((v) => !v)}
            >
              {editing ? "Close edit" : "Edit metadata"}
            </Button>
            <Button variant="outline" size="sm" className="rounded-xl" asChild>
              <Link href="/whatsapp/webinars">
                <ArrowLeft className="size-3.5" />
                Back
              </Link>
            </Button>
            {webinar.status === "Draft" || webinar.status === "Scheduled" ? (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-xl"
                  disabled={!canOutreach}
                  onClick={() => {
                    if (!approved) {
                      toast.error("Approve relevance scope before scheduling.");
                      return;
                    }
                    if (zeroMatch || allIneligible) {
                      toast.error("No eligible audience for outreach.");
                      return;
                    }
                    toast.success("Outreach scheduled (demo — not a campaign builder).");
                  }}
                >
                  <CalendarClock className="size-3.5" />
                  Schedule
                </Button>
                <Button
                  size="sm"
                  className="rounded-xl"
                  disabled={!canOutreach}
                  onClick={() => {
                    if (!approved) {
                      toast.error("Approve relevance scope before launch.");
                      return;
                    }
                    if (zeroMatch || allIneligible) {
                      toast.error("No eligible audience for outreach.");
                      return;
                    }
                    toast.success("Outreach launched (demo — relevance approved).");
                  }}
                >
                  <Rocket className="size-3.5" />
                  Launch
                </Button>
              </>
            ) : null}
          </div>
        }
      />

      {editing ? (
        <section className="glass-panel grid gap-3 rounded-2xl p-5 ring-1 ring-white/8 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="edit-title">Title</Label>
            <Input
              id="edit-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>Market / location</Label>
            <Select value={market} onValueChange={setMarket}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="UK">UK</SelectItem>
                <SelectItem value="UAE">UAE</SelectItem>
                <SelectItem value="UK + UAE">UK + UAE</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-url">URL</Label>
            <Input
              id="edit-url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="edit-desc">Description</Label>
            <Textarea
              id="edit-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
            />
          </div>
          <div className="sm:col-span-2">
            <Button
              size="sm"
              className="rounded-xl"
              onClick={() => {
                setEditing(false);
                toast.success("Webinar metadata updated (demo).");
              }}
            >
              Save metadata
            </Button>
          </div>
        </section>
      ) : null}

      <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
        <span>{webinar.market}</span>
        <span>
          {formatDateTime(webinar.scheduledAt)} · {webinar.timezone}
        </span>
        <span>Outreach: {webinar.outreachMode}</span>
        <span>
          {relevantLeads.length} relevant · {eligibleLeads.length} eligible ·{" "}
          {relevantLeads.length - eligibleLeads.length} excluded
        </span>
        {webinar.url ? (
          <a
            href={webinar.url}
            className="text-primary hover:underline"
            target="_blank"
            rel="noreferrer"
          >
            Event URL
          </a>
        ) : null}
      </div>

      <section className="glass-panel space-y-3 rounded-2xl p-5 ring-1 ring-white/8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="label-eyebrow">Relevance scope</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Outreach actions stay disabled until relevance is approved for this
              webinar.
            </p>
          </div>
          {approved ? (
            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-1 text-[11px] text-emerald-700 ring-1 ring-emerald-500/30 dark:text-emerald-300">
              <CheckCircle2 className="size-3" />
              Relevance approved
            </span>
          ) : (
            <Button
              size="sm"
              className="rounded-xl"
              onClick={() => {
                setApproved(true);
                toast.success("Relevance scope approved (demo).");
              }}
            >
              Approve relevance
            </Button>
          )}
        </div>
        <div className="rounded-xl bg-white/4 p-3 text-sm ring-1 ring-white/8">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
            Template · {webinar.templateName}
          </p>
          <p className="mt-1 text-muted-foreground">{webinar.templatePreview}</p>
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard
          label="Invited"
          value={webinar.engagement.invited}
          spark={[12, 20, 28, 36, 42, webinar.engagement.invited]}
        />
        <MetricCard
          label="Opened"
          value={webinar.engagement.opened}
          spark={[4, 9, 14, 19, 24, webinar.engagement.opened]}
        />
        <MetricCard
          label="Replied"
          value={webinar.engagement.replied}
          spark={[1, 4, 7, 11, 14, webinar.engagement.replied]}
        />
        <MetricCard
          label="Registered"
          value={webinar.engagement.registered}
          spark={[0, 2, 4, 7, 9, webinar.engagement.registered]}
        />
        <MetricCard
          label="Attended"
          value={webinar.engagement.attended}
          spark={[0, 0, 0, 0, 0, webinar.engagement.attended]}
        />
      </div>

      <ChartCard
        className="min-h-[240px]"
        title="Funnel"
        subtitle="Invited → opened → replied → registered"
      >
        <DualSeriesChart
          data={[
            {
              label: "Invited",
              a: webinar.engagement.invited,
              b: webinar.engagement.opened,
            },
            {
              label: "Opened",
              a: webinar.engagement.opened,
              b: webinar.engagement.replied,
            },
            {
              label: "Replied",
              a: webinar.engagement.replied,
              b: webinar.engagement.registered,
            },
            {
              label: "Registered",
              a: webinar.engagement.registered,
              b: webinar.engagement.attended,
            },
          ]}
          aLabel="Stage"
          bLabel="Next stage"
          defaultView="area"
        />
      </ChartCard>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="glass-panel space-y-3 rounded-2xl p-5 ring-1 ring-white/8">
          <p className="label-eyebrow">Smart audience matching</p>
          <p className="text-sm text-muted-foreground">
            Suggested criteria from webinar details:
          </p>
          <ul className="space-y-2">
            {webinar.suggestedCriteria.length === 0 ? (
              <li className="text-sm text-muted-foreground">
                No criteria — zero-match demo.
              </li>
            ) : (
              webinar.suggestedCriteria.map((c) => (
                <li
                  key={c}
                  className="rounded-xl bg-white/4 px-3 py-2 text-sm ring-1 ring-white/8"
                >
                  {c}
                </li>
              ))
            )}
          </ul>
          <p className="pt-2 text-xs text-muted-foreground">
            Lifecycle:{" "}
            {(
              [
                "Draft",
                "Scheduled",
                "Active",
                "Completed",
                "Cancelled",
              ] as CampaignStatus[]
            ).join(" → ")}
          </p>
        </section>

        <AudiencePreview
          data={webinar.audience}
          viewLeadsHref="/whatsapp/leads"
        />
      </div>

      <section className="glass-panel space-y-4 rounded-2xl p-5 ring-1 ring-white/8">
        <div>
          <h2 className="font-serif text-lg font-medium">Relevant leads</h2>
          <p className="text-sm text-muted-foreground">
            {relevantLeads.length} matched ·{" "}
            {webinar.audience.whatsappEligible} WhatsApp eligible ·{" "}
            {webinar.audience.optedOut + webinar.audience.excludedNoConsent}{" "}
            excluded
          </p>
        </div>
        {zeroMatch ? (
          <EmptyState
            title="Zero matches"
            description="No leads match this webinar’s relevance scope. Adjust criteria or keep as cancelled/demo — outreach stays blocked."
          />
        ) : allIneligible ? (
          <EmptyState
            title="All matched leads ineligible"
            description={`${relevantLeads.length} relevant but none WhatsApp-eligible (consent / opt-out). Outreach stays blocked — no arbitrary send.`}
          />
        ) : (
          <ul className="divide-y divide-white/8">
            {relevantLeads.map((lead) => {
              const reasons =
                webinar.leadMatchReasons?.[lead.id] ??
                webinar.suggestedCriteria.slice(0, 2);
              const excluded = lead.optedOut || !lead.whatsappConsent;
              return (
                <li
                  key={lead.id}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/whatsapp/leads/${lead.id}`}
                        className="font-medium hover:text-primary"
                      >
                        {lead.name}
                      </Link>
                      <LeadStatusBadge status={lead.status} />
                      {excluded ? (
                        <span className="rounded-lg bg-muted px-2 py-0.5 text-[11px] text-muted-foreground ring-1 ring-border">
                          Excluded from send
                        </span>
                      ) : (
                        <span className="rounded-lg bg-primary/10 px-2 py-0.5 text-[11px] text-primary ring-1 ring-primary/20">
                          Eligible
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground line-clamp-1">
                      {lead.conversationSummary}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Why matched: {reasons.join(" · ")}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="glass-panel space-y-3 rounded-2xl p-5 ring-1 ring-white/8">
        <p className="label-eyebrow">Context history</p>
        <ul className="space-y-2 text-sm text-muted-foreground">
          <li>
            Created as {webinar.status} · mode {webinar.outreachMode}
          </li>
          <li>
            Audience last reviewed: {formatDateTime(webinar.scheduledAt)}{" "}
            (scheduled window)
          </li>
          <li>
            Relevance {approved ? "approved" : "pending"} · outreach{" "}
            {canOutreach ? "available" : "blocked"}
          </li>
        </ul>
      </section>
    </div>
  );
}
