import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { ArrowLeft, CalendarClock, Loader2, Rocket } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/admin/EmptyState";
import { AgentsPageSkeleton } from "@/components/whatsapp/AgentsPageSkeleton";
import { PageHeader } from "@/components/admin/PageHeader";
import { AudiencePreview } from "@/components/whatsapp/AudiencePreview";
import {
  CampaignStatusBadge,
  LeadStatusBadge,
} from "@/components/whatsapp/LeadStatusBadge";
import { MetricCard } from "@/components/whatsapp/MetricCard";
import { InteraktPill } from "@/components/whatsapp/InteraktPill";
import {
  ChartCard,
  DualSeriesChart,
} from "@/components/whatsapp/WorkerCharts";
import { Button } from "@/components/ui/button";
import { DateTimePicker } from "@/components/ui/date-time-picker";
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
import type {
  AudiencePreview as AudiencePreviewData,
  CampaignStatus,
  WhatsAppLead,
  WhatsAppWebinar,
} from "@/data/whatsappWorkerMock";
import { ApiError } from "@/lib/apiClient";
import { formatDateTime } from "@/lib/format";
import {
  createWhatsAppWebinar,
  fetchWhatsAppTemplates,
  fetchWhatsAppWebinar,
  fetchWhatsAppWebinarMatches,
  fetchWhatsAppWebinarMetrics,
  previewWhatsAppWebinarAudience,
  sendWhatsAppWebinarTemplate,
  setWhatsAppTemplateActive,
} from "@/services/whatsappApi";

type TemplateRecord = Record<string, unknown>;

function readString(record: TemplateRecord, keys: string[], fallback = "") {
  for (const key of keys) {
    const value = record[key];
    if (value != null && value !== "") return String(value);
  }
  return fallback;
}

function readBool(record: TemplateRecord, keys: string[], fallback = false) {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "boolean") return value;
    if (value === 1 || value === "1" || value === "true") return true;
    if (value === 0 || value === "0" || value === "false") return false;
  }
  return fallback;
}

function templateId(template: TemplateRecord) {
  return readString(template, ["id", "templateId", "template_id", "name"]);
}

function templateName(template: TemplateRecord) {
  return readString(template, ["name", "title", "label"], templateId(template));
}

function templatePreview(template: TemplateRecord) {
  return readString(template, ["preview", "body", "content", "message"]);
}

function approvedTemplates(templates: TemplateRecord[]) {
  return templates.filter((template) =>
    readBool(template, ["approved", "isApproved", "is_approved", "active"], true),
  );
}

function metricNumber(
  metrics: Record<string, unknown>,
  keys: string[],
  fallback: number,
) {
  for (const key of keys) {
    const raw = metrics[key];
    const value = Number(raw);
    if (Number.isFinite(value)) return value;
  }
  return fallback;
}

function audienceFromMatches(matches: WhatsAppLead[]) {
  const whatsappEligible = matches.filter((lead) => lead.whatsappConsent).length;
  const optedOut = matches.filter((lead) => lead.optedOut).length;
  const excludedNoConsent = matches.filter(
    (lead) => !lead.whatsappConsent && !lead.optedOut,
  ).length;
  return {
    total: matches.length,
    matching: matches.length,
    whatsappEligible,
    excludedNoConsent,
    optedOut,
    finalAudience: matches.filter(
      (lead) => lead.whatsappConsent && !lead.optedOut,
    ).length,
  };
}

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError
    ? err.message
    : err instanceof Error
      ? err.message
      : fallback;
}

/** `datetime-local` → ISO-8601 UTC (Postman / Laravel expect `...Z`). */
function scheduledAtToIso(localValue: string): string | null {
  const trimmed = localValue.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  const withSeconds = new Date(`${trimmed}:00`);
  if (!Number.isNaN(withSeconds.getTime())) return withSeconds.toISOString();
  return null;
}

function normalizeHttpUrl(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function createCriteria(market: string) {
  if (market.includes("UK") && market.includes("UAE")) {
    return { locations: ["UK", "UAE"] };
  }
  if (market.includes("UAE")) return { locations: ["UAE"] };
  return { locations: ["UK"] };
}

export function WhatsAppWebinarNewPage() {
  const [, setLocation] = useLocation();
  const [title, setTitle] = useState("");
  const [market, setMarket] = useState("UK");
  const [mode, setMode] = useState("Manual");
  const [description, setDescription] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [url, setUrl] = useState("");
  const [templateIdValue, setTemplateIdValue] = useState("");
  const [relevanceApproved, setRelevanceApproved] = useState(false);
  const [templates, setTemplates] = useState<TemplateRecord[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const [savingStatus, setSavingStatus] = useState<CampaignStatus | null>(null);
  const saving = savingStatus != null;
  const [previewing, setPreviewing] = useState(false);
  const [previewAudience, setPreviewAudience] =
    useState<AudiencePreviewData | null>(null);
  const [previewMatches, setPreviewMatches] = useState<WhatsAppLead[]>([]);

  useEffect(() => {
    let active = true;
    const loadTemplates = async () => {
      setLoadingTemplates(true);
      try {
        const result = await fetchWhatsAppTemplates({ active: true });
        if (!active) return;
        const next = approvedTemplates(result.items);
        setTemplates(next);
        setTemplateIdValue((current) => current || templateId(next[0] ?? {}));
      } catch (err) {
        toast.error(errorMessage(err, "Unable to load WhatsApp templates."));
      } finally {
        if (active) setLoadingTemplates(false);
      }
    };
    void loadTemplates();
    return () => {
      active = false;
    };
  }, []);

  const selectedTemplate = templates.find(
    (template) => templateId(template) === templateIdValue,
  );

  const runAudiencePreview = async () => {
    setPreviewing(true);
    try {
      const marketValue =
        market === "UAE"
          ? "UAE"
          : market === "UK + UAE"
            ? "UK + UAE"
            : "UK";
      const result = await previewWhatsAppWebinarAudience({
        market: marketValue,
        criteria: createCriteria(market),
      });
      setPreviewAudience(result.audience);
      setPreviewMatches(result.items);
      toast.success(result.message);
    } catch (err) {
      toast.error(errorMessage(err, "Unable to preview audience."));
    } finally {
      setPreviewing(false);
    }
  };

  const create = async (status: CampaignStatus) => {
    if (!title.trim()) {
      toast.error("Add a webinar title.");
      return;
    }
    const isoScheduledAt = scheduledAtToIso(scheduledAt);
    if (!isoScheduledAt) {
      toast.error("Choose a valid date and time.");
      return;
    }
    setSavingStatus(status);
    try {
      // Exact Postman "WhatsApp Create Webinar" shape (extra fields caused 422).
      const payload: Record<string, unknown> = {
        title: title.trim(),
        market: market.includes("UAE") && !market.includes("UK") ? "UAE" : "UK",
        scheduledAt: isoScheduledAt,
        timezone:
          Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/London",
        description: [
          description.trim() || "Webinar context",
          normalizeHttpUrl(url) ? `URL: ${normalizeHttpUrl(url)}` : "",
          selectedTemplate
            ? `Template: ${templateName(selectedTemplate)}`
            : "",
        ]
          .filter(Boolean)
          .join("\n"),
        status,
        // Backend literal currently accepts only "Manual" (422 on Automatic).
        outreachMode: "Manual",
        externalId: `jm-web-${Date.now()}`,
        criteria: createCriteria(market),
      };
      // UI-only until PATCH relevance exists — do not send to create.
      void relevanceApproved;
      void templateIdValue;

      const result = await createWhatsAppWebinar(payload);
      if (!result.webinar.id) {
        toast.error("Webinar created but no id returned.");
        setLocation("/whatsapp/webinars");
        return;
      }
      toast.success(result.message);
      setLocation(`/whatsapp/webinars/${result.webinar.id}`);
    } catch (err) {
      toast.error(errorMessage(err, "Unable to create webinar."));
    } finally {
      setSavingStatus(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="New webinar context"
        description="Capture webinar fields and review relevance. Outreach only after relevance scope is approved."
        breadcrumbs={[
          { label: "Agents", href: "/whatsapp" },
          { label: "Webinars", href: "/whatsapp/webinars" },
          { label: "New" },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <InteraktPill />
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
                  <SelectItem value="Automatic" disabled>
                    Automatic (coming soon)
                  </SelectItem>
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                Only Manual outreach is available for now.
              </p>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="web-when">Date / time</Label>
            <DateTimePicker
              id="web-when"
              value={scheduledAt}
              onChange={setScheduledAt}
              placeholder="Pick webinar date & time"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="web-url">Webinar URL</Label>
            <Input
              id="web-url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://..."
            />
          </div>
          <div className="space-y-2">
            <Label>Approved template</Label>
            <Select
              value={templateIdValue}
              onValueChange={setTemplateIdValue}
              disabled={loadingTemplates || templates.length === 0}
            >
              <SelectTrigger>
                <SelectValue
                  placeholder={
                    loadingTemplates ? "Loading templates..." : "Select template"
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {templates.map((template) => (
                  <SelectItem key={templateId(template)} value={templateId(template)}>
                    {templateName(template)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="rounded-xl bg-white/4 p-3 text-sm text-muted-foreground ring-1 ring-white/8">
              {selectedTemplate
                ? templatePreview(selectedTemplate) || "No preview supplied."
                : "Templates are loaded from the WhatsApp template API."}
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="web-desc">Description</Label>
            <Textarea
              id="web-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              placeholder="What this session covers..."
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
                Confirm the audience scope before saving. Matching starts after
                the webinar exists.
              </span>
            </span>
          </label>
          <div className="flex flex-wrap gap-2">
            <Button
              className="rounded-xl"
              disabled={saving}
              onClick={() => void create("Draft")}
            >
              {savingStatus === "Draft" ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : null}
              {savingStatus === "Draft" ? "Saving…" : "Save draft"}
            </Button>
            <Button
              variant="outline"
              className="rounded-xl"
              disabled={!relevanceApproved || saving}
              onClick={() => void create("Scheduled")}
            >
              {savingStatus === "Scheduled" ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <CalendarClock className="size-3.5" />
              )}
              {savingStatus === "Scheduled"
                ? "Scheduling…"
                : "Schedule outreach"}
            </Button>
          </div>
        </section>

        <div className="space-y-4">
          <section className="glass-panel space-y-4 rounded-2xl p-5 ring-1 ring-white/8">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="label-eyebrow">Audience preview</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Estimate who this webinar would reach before you save.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="rounded-xl"
                disabled={previewing}
                onClick={() => void runAudiencePreview()}
              >
                {previewing ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : null}
                {previewing ? "Previewing…" : "Preview audience"}
              </Button>
            </div>
            {previewAudience ? (
              <>
                <AudiencePreview
                  data={previewAudience}
                  viewLeadsHref="/whatsapp/leads"
                />
                {previewMatches.length > 0 ? (
                  <ul className="divide-y divide-white/8 rounded-xl ring-1 ring-white/8">
                    {previewMatches.slice(0, 8).map((lead) => (
                      <li
                        key={lead.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
                      >
                        <span className="truncate font-medium">{lead.name}</span>
                        <LeadStatusBadge status={lead.status} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Preview returned no matching leads.
                  </p>
                )}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Choose market criteria, then preview eligible audience before
                saving the webinar.
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

export function WhatsAppWebinarDetailPage() {
  const params = useParams<{ id: string }>();
  const webinarId = params.id ?? "";
  const [webinar, setWebinar] = useState<WhatsAppWebinar | null>(null);
  const [matches, setMatches] = useState<WhatsAppLead[]>([]);
  const [metrics, setMetrics] = useState<Record<string, unknown>>({});
  const [templates, setTemplates] = useState<TemplateRecord[]>([]);
  const [templateIdValue, setTemplateIdValue] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sendIntent, setSendIntent] = useState<"schedule" | "launch" | null>(
    null,
  );
  const sending = sendIntent != null;
  const [toggleIntent, setToggleIntent] = useState<"active" | "inactive" | null>(
    null,
  );
  const togglingTemplate = toggleIntent != null;

  const load = useCallback(async () => {
    if (!webinarId) return;
    setLoading(true);
    setError(null);
    try {
      const [webinarRes, matchesRes, metricsRes, templatesRes] =
        await Promise.all([
          fetchWhatsAppWebinar(webinarId),
          fetchWhatsAppWebinarMatches(webinarId, {
            eligible: false,
            limit: 100,
            offset: 0,
          }),
          fetchWhatsAppWebinarMetrics(webinarId),
          fetchWhatsAppTemplates({ active: true }),
        ]);
      if (!webinarRes.webinar) {
        setWebinar(null);
        return;
      }
      const nextTemplates = approvedTemplates(templatesRes.items);
      setWebinar(webinarRes.webinar);
      setMatches(matchesRes.items);
      setMetrics(metricsRes);
      setTemplates(nextTemplates);
      setTemplateIdValue((current) => current || templateId(nextTemplates[0] ?? {}));
    } catch (err) {
      const message = errorMessage(err, "Unable to load webinar.");
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [webinarId]);

  useEffect(() => {
    void load();
  }, [load]);

  const audience = useMemo(() => {
    if (matches.length > 0) return audienceFromMatches(matches);
    return webinar?.audience ?? audienceFromMatches([]);
  }, [matches, webinar]);

  const engagement = useMemo(() => {
    const base = webinar?.engagement ?? {
      invited: 0,
      opened: 0,
      replied: 0,
      registered: 0,
      attended: 0,
    };
    return {
      invited: metricNumber(metrics, ["invited", "sent", "messagesSent"], base.invited),
      opened: metricNumber(metrics, ["opened", "opens"], base.opened),
      replied: metricNumber(metrics, ["replied", "replies"], base.replied),
      registered: metricNumber(
        metrics,
        ["registered", "registrations"],
        base.registered,
      ),
      attended: metricNumber(metrics, ["attended", "attendance"], base.attended),
    };
  }, [metrics, webinar]);

  const eligibleLeads = matches.filter(
    (lead) => lead.whatsappConsent && !lead.optedOut,
  );
  const zeroMatch = matches.length === 0;
  const allIneligible = matches.length > 0 && eligibleLeads.length === 0;
  const relevanceApproved = Boolean(webinar?.relevanceApproved);
  const canOutreach =
    Boolean(webinar) &&
    relevanceApproved &&
    !zeroMatch &&
    !allIneligible &&
    (webinar?.status === "Draft" || webinar?.status === "Scheduled");
  const selectedTemplate = templates.find(
    (template) => templateId(template) === templateIdValue,
  );

  const toggleSelectedTemplate = async (active: boolean) => {
    if (!templateIdValue) {
      toast.error("Select a template first.");
      return;
    }
    setToggleIntent(active ? "active" : "inactive");
    try {
      const result = await setWhatsAppTemplateActive(templateIdValue, active);
      toast.success(result.message);
      await load();
    } catch (err) {
      toast.error(errorMessage(err, "Unable to update template."));
    } finally {
      setToggleIntent(null);
    }
  };

  const sendTemplate = async (intent: "schedule" | "launch") => {
    if (!webinar) return;
    if (!canOutreach) {
      toast.error(
        !relevanceApproved
          ? "Approve relevance scope before outreach."
          : "No eligible audience for outreach.",
      );
      return;
    }
    const name =
      templateName(selectedTemplate ?? {}) ||
      templateIdValue ||
      "webinar_invite_v1";
    if (!name) {
      toast.error("Select an active WhatsApp template first.");
      return;
    }
    setSendIntent(intent);
    try {
      const result = await sendWhatsAppWebinarTemplate(
        webinar.id,
        {
          templateName: name,
          language: "en",
          params: {
            link: webinar.url || undefined,
            title: webinar.title,
            intent,
          },
          leadIds: eligibleLeads.map((lead) => lead.id),
        },
        `${webinar.id}-${intent}-${Date.now()}`,
      );
      toast.success(result.message);
      await load();
    } catch (err) {
      toast.error(errorMessage(err, "Unable to send webinar template."));
    } finally {
      setSendIntent(null);
    }
  };

  if (loading) {
    return <AgentsPageSkeleton variant="webinar-detail" />;
  }

  if (error) {
    return (
      <EmptyState
        title="Could not load webinar"
        description={error}
        action={
          <Button className="rounded-xl" onClick={() => void load()}>
            Retry
          </Button>
        }
      />
    );
  }

  if (!webinar) {
    return (
      <EmptyState
        title="Webinar not found"
        description="The webinar was not returned by the WhatsApp API."
        action={
          <Button asChild className="rounded-xl">
            <Link href="/whatsapp/webinars">Back to webinars</Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={webinar.title}
        description={webinar.description}
        breadcrumbs={[
          { label: "Agents", href: "/whatsapp" },
          { label: "Webinars", href: "/whatsapp/webinars" },
          { label: webinar.title },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <InteraktPill />
            <CampaignStatusBadge status={webinar.status} />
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
                  disabled={!canOutreach || sending}
                  onClick={() => void sendTemplate("schedule")}
                >
                  {sendIntent === "schedule" ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <CalendarClock className="size-3.5" />
                  )}
                  {sendIntent === "schedule" ? "Scheduling…" : "Schedule"}
                </Button>
                <Button
                  size="sm"
                  className="rounded-xl"
                  disabled={!canOutreach || sending}
                  onClick={() => void sendTemplate("launch")}
                >
                  {sendIntent === "launch" ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Rocket className="size-3.5" />
                  )}
                  {sendIntent === "launch" ? "Launching…" : "Launch"}
                </Button>
              </>
            ) : null}
          </div>
        }
      />

      <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
        <span>{webinar.market}</span>
        <span>
          {formatDateTime(webinar.scheduledAt)} - {webinar.timezone}
        </span>
        <span>Outreach: {webinar.outreachMode}</span>
        <span>
          {matches.length} relevant - {eligibleLeads.length} eligible -{" "}
          {matches.length - eligibleLeads.length} excluded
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
              Choose an approved template, then send only to eligible matched
              leads.
            </p>
          </div>
          <span className="rounded-lg bg-white/5 px-2 py-1 text-[11px] ring-1 ring-white/10">
            {relevanceApproved ? "Ready for outreach" : "Blocked"}
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>Approved template</Label>
            <Select
              value={templateIdValue}
              onValueChange={setTemplateIdValue}
              disabled={templates.length === 0}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select template" />
              </SelectTrigger>
              <SelectContent>
                {templates.map((template) => (
                  <SelectItem key={templateId(template)} value={templateId(template)}>
                    {templateName(template)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="rounded-xl bg-white/4 p-3 text-sm ring-1 ring-white/8">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Template preview
            </p>
            <p className="mt-1 text-muted-foreground">
              {selectedTemplate
                ? templatePreview(selectedTemplate) || "No preview supplied."
                : "Templates are loaded from the WhatsApp template API."}
            </p>
            {templateIdValue ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-xl"
                  disabled={togglingTemplate}
                  onClick={() => void toggleSelectedTemplate(true)}
                >
                  {toggleIntent === "active" ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : null}
                  {toggleIntent === "active" ? "Updating…" : "Set active"}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="rounded-xl"
                  disabled={togglingTemplate}
                  onClick={() => void toggleSelectedTemplate(false)}
                >
                  {toggleIntent === "inactive" ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : null}
                  {toggleIntent === "inactive" ? "Updating…" : "Set inactive"}
                </Button>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard label="Invited" value={engagement.invited} />
        <MetricCard label="Opened" value={engagement.opened} />
        <MetricCard label="Replied" value={engagement.replied} />
        <MetricCard label="Registered" value={engagement.registered} />
        <MetricCard label="Attended" value={engagement.attended} />
      </div>

      <ChartCard
        className="min-h-[240px]"
        title="Funnel"
        subtitle="Invited -> opened -> replied -> registered"
      >
        <DualSeriesChart
          data={[
            { label: "Invited", a: engagement.invited, b: engagement.opened },
            { label: "Opened", a: engagement.opened, b: engagement.replied },
            {
              label: "Replied",
              a: engagement.replied,
              b: engagement.registered,
            },
            {
              label: "Registered",
              a: engagement.registered,
              b: engagement.attended,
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
                No criteria returned by the API.
              </li>
            ) : (
              webinar.suggestedCriteria.map((criterion) => (
                <li
                  key={criterion}
                  className="rounded-xl bg-white/4 px-3 py-2 text-sm ring-1 ring-white/8"
                >
                  {criterion}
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
            ).join(" -> ")}
          </p>
        </section>

        <AudiencePreview data={audience} viewLeadsHref="/whatsapp/leads" />
      </div>

      <section className="glass-panel space-y-4 rounded-2xl p-5 ring-1 ring-white/8">
        <div>
          <h2 className="font-serif text-lg font-medium">Relevant leads</h2>
          <p className="text-sm text-muted-foreground">
            {matches.length} matched - {audience.whatsappEligible} WhatsApp
            eligible - {audience.optedOut + audience.excludedNoConsent} excluded
          </p>
        </div>
        {zeroMatch ? (
          <EmptyState
            title="Zero matches"
            description="No leads match this webinar's relevance scope."
          />
        ) : allIneligible ? (
          <EmptyState
            title="All matched leads ineligible"
            description={`${matches.length} relevant but none WhatsApp-eligible (consent / opt-out). Outreach stays blocked.`}
          />
        ) : (
          <ul className="divide-y divide-white/8">
            {matches.map((lead) => {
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
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

    </div>
  );
}
