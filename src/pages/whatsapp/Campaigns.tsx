import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { toast } from "sonner";
import { PageHeader } from "@/components/admin/PageHeader";
import { EmptyState } from "@/components/admin/EmptyState";
import { Button } from "@/components/ui/button";
import { AgentsPageSkeleton } from "@/components/whatsapp/AgentsPageSkeleton";
import { OriginBadge } from "@/components/whatsapp/OriginBadge";
import type { WhatsAppLead, WhatsAppWebinar } from "@/data/whatsappWorkerMock";
import { ApiError } from "@/lib/apiClient";
import {
  PROGRESSION,
  attributionLabel,
  campaignReports,
  leadAttribution,
  leadOrigin,
  leadOriginLabel,
  progressionStage,
  useIntakePolicy,
  INTAKE_CADENCE,
  type CampaignReport,
  type LeadOrigin,
} from "@/lib/whatsappCampaigns";
import { leadChatHref } from "@/lib/whatsappOps";
import { cn } from "@/lib/utils";
import {
  fetchWhatsAppLeads,
  fetchWhatsAppWebinars,
} from "@/services/whatsappApi";

function readCampaignKey(): string | null {
  try {
    return new URLSearchParams(window.location.search).get("campaign");
  } catch {
    return null;
  }
}

const JOURNEYS: { title: string; steps: string[] }[] = [
  {
    title: "Organic inbound",
    steps: [
      "The person messages Joseph Mews on WhatsApp first.",
      "The lead is stored with inbound set and no campaign name.",
      "Joe qualifies and can book. The campaign stays unlinked until a source is recorded.",
    ],
  },
  {
    title: "Outbound",
    steps: [
      "A named sheet, ad, or list is the source.",
      "Ops uploads that file on the Data page. The source string is the campaign.",
      "Joe messages them. Progression is counted on that campaign.",
    ],
  },
  {
    title: "Webinar",
    steps: [
      "The lead id is on a webinar record, or the source names that webinar.",
      "The campaign is the webinar, not the sheet filename.",
      "A Meta source plus that link is Meta → webinar → this lead.",
    ],
  },
];

export function WhatsAppCampaignsPage() {
  const [leads, setLeads] = useState<WhatsAppLead[]>([]);
  const [webinars, setWebinars] = useState<WhatsAppWebinar[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(readCampaignKey);
  const [policy] = useIntakePolicy();

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [leadRes, webinarRes] = await Promise.all([
        fetchWhatsAppLeads({ limit: 200, offset: 0 }),
        fetchWhatsAppWebinars({ limit: 50, offset: 0 }),
      ]);
      setLeads(leadRes.items);
      setWebinars(webinarRes.items);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Unable to load campaigns.";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const reports = useMemo(
    () => campaignReports(leads, webinars),
    [leads, webinars],
  );
  const selected =
    reports.find((row) => row.key === selectedKey) ?? reports[0] ?? null;

  const originTotals = useMemo(() => {
    const totals: Record<LeadOrigin, number> = {
      webinar: 0,
      outbound: 0,
      organic_inbound: 0,
    };
    for (const lead of leads) totals[leadOrigin(lead, webinars)] += 1;
    return totals;
  }, [leads, webinars]);

  const metaToWebinar = useMemo(
    () =>
      leads.filter((lead) => leadAttribution(lead, webinars) === "meta_to_webinar")
        .length,
    [leads, webinars],
  );

  const selectReport = (row: CampaignReport) => {
    setSelectedKey(row.key);
    const url = `/whatsapp/campaigns?campaign=${encodeURIComponent(row.key)}`;
    window.history.replaceState(null, "", url);
  };

  if (loading) return <AgentsPageSkeleton variant="leads" />;

  if (error) {
    return (
      <EmptyState
        title="Could not load campaigns"
        description={error}
        action={
          <Button className="rounded-xl" onClick={() => void load()}>
            Retry
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campaigns"
        description="Webinar, outbound, and organic inbound leads, linked to a campaign only when the record identifies one."
        actions={
          <Button variant="outline" size="sm" className="rounded-xl" asChild>
            <Link href="/whatsapp/data">Upload intake</Link>
          </Button>
        }
      />

      <section className="grid gap-3 sm:grid-cols-3" aria-label="Lead origin">
        {(
          [
            ["webinar", "On a webinar record"],
            ["outbound", "Sheet, ad, or list"],
            ["organic_inbound", "They messaged first, no campaign"],
          ] as const
        ).map(([origin, hint]) => (
          <div
            key={origin}
            className="glass-panel rounded-2xl px-4 py-3 ring-1 ring-white/8"
          >
            <OriginBadge origin={origin} />
            <p className="mt-2 font-serif text-2xl tabular-nums">
              {originTotals[origin]}
            </p>
            <p className="text-xs text-muted-foreground">{hint}</p>
          </div>
        ))}
      </section>

      <section className="glass-panel space-y-4 rounded-2xl p-5 ring-1 ring-white/8">
        <div>
          <p className="label-eyebrow">Journeys</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {metaToWebinar}{" "}
            {metaToWebinar === 1 ? "lead is" : "leads are"} attributed Meta →
            webinar. A Meta source with no webinar link is not counted as a
            registration.
          </p>
        </div>
        <div className="grid gap-3 lg:grid-cols-3">
          {JOURNEYS.map((journey) => (
            <div
              key={journey.title}
              className="rounded-xl bg-white/[0.03] p-3 ring-1 ring-white/8"
            >
              <p className="text-sm font-medium">{journey.title}</p>
              <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs text-muted-foreground">
                {journey.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Intake is still a file. Cadence is{" "}
          <span className="text-foreground">
            {INTAKE_CADENCE.find((row) => row.id === policy.cadence)?.label ??
              "Each export"}
          </span>
          {policy.owner.trim() ? ` · owner ${policy.owner.trim()}` : " · owner not named"}
          . Set that on{" "}
          <Link href="/whatsapp/data" className="text-primary hover:underline">
            Data
          </Link>
          . Meta and the registration form do not create leads here yet.
        </p>
      </section>

      {reports.length === 0 ? (
        <EmptyState
          title="No leads to group"
          description="Campaigns appear once the lead pool has records."
        />
      ) : (
        <>
          <section className="glass-panel overflow-hidden rounded-2xl ring-1 ring-white/8">
            <div className="border-b border-white/8 px-5 py-4">
              <h2 className="font-serif text-lg font-medium">By campaign</h2>
              <p className="text-sm text-muted-foreground">
                A row exists only when a webinar or a source name is on the lead.
                Everyone else is “No campaign on record”.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  <tr className="border-b border-white/8">
                    <th className="px-4 py-2 font-medium">Campaign</th>
                    <th className="px-4 py-2 font-medium">Leads</th>
                    <th className="px-4 py-2 font-medium">Webinar</th>
                    <th className="px-4 py-2 font-medium">Outbound</th>
                    <th className="px-4 py-2 font-medium">Organic</th>
                    <th className="px-4 py-2 font-medium">Booked</th>
                    <th className="px-4 py-2 font-medium">Meta → webinar</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.map((row) => (
                    <tr
                      key={row.key}
                      className={cn(
                        "cursor-pointer border-b border-white/8 last:border-0 hover:bg-white/4",
                        selected?.key === row.key && "bg-primary/5",
                      )}
                      onClick={() => selectReport(row)}
                    >
                      <th scope="row" className="px-4 py-3 text-left font-medium">
                        {row.href ? (
                          <Link
                            href={row.href}
                            className="hover:text-primary"
                            onClick={(event) => event.stopPropagation()}
                          >
                            {row.label}
                          </Link>
                        ) : (
                          row.label
                        )}
                      </th>
                      <td className="px-4 py-3 tabular-nums">{row.leads.length}</td>
                      <td className="px-4 py-3 tabular-nums">{row.origins.webinar}</td>
                      <td className="px-4 py-3 tabular-nums">{row.origins.outbound}</td>
                      <td className="px-4 py-3 tabular-nums">
                        {row.origins.organic_inbound}
                      </td>
                      <td className="px-4 py-3 tabular-nums">{row.stages.booked}</td>
                      <td className="px-4 py-3 tabular-nums">{row.metaToWebinar}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {selected ? (
            <section className="space-y-3" aria-label="Lead progression">
              <div>
                <h2 className="font-serif text-lg font-medium">
                  {selected.label}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {selected.leads.length} in this campaign. Stages follow the
                  lead status already on the record.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {PROGRESSION.map((stage) => {
                  const inStage = selected.leads.filter(
                    (item) => progressionStage(item).id === stage.id,
                  );
                  return (
                    <div
                      key={stage.id}
                      className="glass-panel flex min-h-36 flex-col rounded-2xl p-3 ring-1 ring-white/8"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-xs font-medium">{stage.label}</p>
                        <p className="font-serif text-lg tabular-nums">
                          {inStage.length}
                        </p>
                      </div>
                      <ul className="mt-2 space-y-1">
                        {inStage.slice(0, 4).map((item) => (
                          <li key={item.id}>
                            <Link
                              href={leadChatHref(item.id)}
                              className="flex items-center justify-between gap-2 rounded-lg px-1 py-1 text-xs hover:bg-white/6"
                            >
                              <span className="truncate">{item.name}</span>
                              <OriginBadge
                                origin={leadOrigin(item, webinars)}
                              />
                            </Link>
                          </li>
                        ))}
                      </ul>
                      {inStage.length > 4 ? (
                        <p className="mt-auto pt-2 text-[11px] text-muted-foreground">
                          +{inStage.length - 4} more
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
              <ul className="space-y-1 text-xs text-muted-foreground">
                {selected.leads.slice(0, 8).map((item) => (
                  <li key={item.id}>
                    {item.name}: {leadOriginLabel(leadOrigin(item, webinars))} ·{" "}
                    {attributionLabel(leadAttribution(item, webinars))}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
