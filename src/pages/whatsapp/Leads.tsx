import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { PageHeader } from "@/components/admin/PageHeader";
import { FilterBar } from "@/components/admin/FilterBar";
import { EmptyState } from "@/components/admin/EmptyState";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DemoDataBadge } from "@/components/whatsapp/DemoDataBadge";
import { InteraktPill } from "@/components/whatsapp/InteraktPill";
import { LeadStatusBadge } from "@/components/whatsapp/LeadStatusBadge";
import { MetricCard } from "@/components/whatsapp/MetricCard";
import {
  INTERAKT_CONNECTED,
  WORKER_NAME,
  leadInitials,
  type InterestLevel,
  type MarketFocus,
  whatsappLeads,
} from "@/data/whatsappWorkerMock";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

type QuickFilter =
  | "all"
  | "high_intent"
  | "active"
  | "handoff"
  | "no_response"
  | "not_contacted"
  | "high_interest"
  | "link_sent"
  | "verified_booked"
  | "inbound"
  | "opt_out"
  | "conflict"
  | "partial";

function readQuickFromSearch(): QuickFilter {
  try {
    const q = new URLSearchParams(window.location.search).get("filter");
    const allowed: QuickFilter[] = [
      "high_intent",
      "active",
      "handoff",
      "no_response",
      "not_contacted",
      "high_interest",
      "link_sent",
      "verified_booked",
      "inbound",
      "opt_out",
      "conflict",
      "partial",
    ];
    if (q && (allowed as string[]).includes(q)) return q as QuickFilter;
  } catch {
    /* ignore */
  }
  return "all";
}

const quickFilters: { key: QuickFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "inbound", label: "Inbound / new" },
  { key: "high_intent", label: "High intent" },
  { key: "link_sent", label: "Link / awaiting" },
  { key: "verified_booked", label: "Verified booked" },
  { key: "active", label: "Active" },
  { key: "handoff", label: "Handoff" },
  { key: "opt_out", label: "Opt-out" },
  { key: "conflict", label: "Conflicts" },
  { key: "partial", label: "Partial data" },
  { key: "no_response", label: "No response" },
  { key: "not_contacted", label: "Not contacted" },
];

function matchesQuick(
  lead: (typeof whatsappLeads)[number],
  quick: QuickFilter,
): boolean {
  const status = lead.status;
  switch (quick) {
    case "high_intent":
      return status === "High Intent" || status === "Link Sent";
    case "active":
      return status === "Active Conversation";
    case "handoff":
      return (
        status === "Human Handoff" ||
        lead.handoffState === "pending" ||
        lead.handoffState === "failed"
      );
    case "no_response":
      return status === "No Response";
    case "not_contacted":
      return status === "Not Contacted" || status === "New";
    case "link_sent":
      return (
        status === "Link Sent" ||
        status === "Awaiting Booking" ||
        lead.bookingState === "link_sent" ||
        lead.bookingState === "awaiting"
      );
    case "verified_booked":
      return status === "Verified Booked" || lead.bookingState === "verified";
    case "inbound":
      return lead.inbound || status === "New";
    case "opt_out":
      return lead.optedOut || status === "Opted Out";
    case "conflict":
      return lead.hasConflict;
    case "partial":
      return lead.completeness === "partial" || lead.completeness === "unknown";
    case "high_interest":
      return true;
    default:
      return true;
  }
}

type ViewState = "ready" | "loading" | "error" | "forbidden";

export function WhatsAppLeadsPage() {
  const [, setLocation] = useLocation();
  const [search, setSearch] = useState("");
  const [quick, setQuick] = useState<QuickFilter>(readQuickFromSearch);
  const [interest, setInterest] = useState<string>("all");
  const [market, setMarket] = useState<string>("all");
  const [rep, setRep] = useState<string>("all");
  const [viewState, setViewState] = useState<ViewState>("ready");

  const handoffCount = whatsappLeads.filter(
    (l) => l.status === "Human Handoff" || l.handoffRequested,
  ).length;
  const linkCount = whatsappLeads.filter((l) =>
    matchesQuick(l, "link_sent"),
  ).length;
  const bookedCount = whatsappLeads.filter((l) =>
    matchesQuick(l, "verified_booked"),
  ).length;

  const reps = useMemo(
    () => [...new Set(whatsappLeads.map((l) => l.assignedRep))].sort(),
    [],
  );

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return whatsappLeads.filter((lead) => {
      if (quick === "high_interest" && lead.interest !== "High") return false;
      if (!matchesQuick(lead, quick)) return false;
      if (interest !== "all" && lead.interest !== interest) return false;
      if (market !== "all" && lead.market !== market) return false;
      if (rep !== "all" && lead.assignedRep !== rep) return false;
      if (!q) return true;
      return (
        lead.name.toLowerCase().includes(q) ||
        lead.phone.toLowerCase().includes(q) ||
        lead.email.toLowerCase().includes(q) ||
        lead.source.toLowerCase().includes(q) ||
        lead.assignedRep.toLowerCase().includes(q)
      );
    });
  }, [search, quick, interest, market, rep]);

  const setQuickFilter = (key: QuickFilter) => {
    setQuick(key);
    const url = key === "all" ? "/whatsapp/leads" : `/whatsapp/leads?filter=${key}`;
    window.history.replaceState(null, "", url);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Leads"
        description="Search and filter the pool. Link sent stays separate from verified booked — lightweight detail, not a full inbox."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <DemoDataBadge />
            <span className="text-sm text-muted-foreground">{WORKER_NAME}</span>
            <InteraktPill connected={INTERAKT_CONNECTED} />
            <Select
              value={viewState}
              onValueChange={(v) => setViewState(v as ViewState)}
            >
              <SelectTrigger
                className="h-8 w-[130px] rounded-xl text-xs"
                aria-label="List view state"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ready">Ready</SelectItem>
                <SelectItem value="loading">Loading</SelectItem>
                <SelectItem value="error">Error</SelectItem>
                <SelectItem value="forbidden">No permission</SelectItem>
              </SelectContent>
            </Select>
          </div>
        }
      />

      {viewState === "loading" ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading leads">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="glass-panel h-24 animate-pulse rounded-2xl bg-white/5 ring-1 ring-white/8"
            />
          ))}
        </div>
      ) : null}

      {viewState === "error" ? (
        <EmptyState
          title="Could not load leads"
          description="Tenant lead list failed. Retry when the worker API is available."
          action={
            <Button
              className="rounded-xl"
              onClick={() => setViewState("ready")}
            >
              Retry
            </Button>
          }
        />
      ) : null}

      {viewState === "forbidden" ? (
        <EmptyState
          title="No permission for this tenant"
          description="Your role cannot view WhatsApp worker leads. Ask an admin for access."
        />
      ) : null}

      {viewState !== "ready" ? null : (
      <>
      <section aria-label="Lead pool" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard label="In pool" value={whatsappLeads.length} hint="All leads" />
        <MetricCard label="Showing" value={filtered.length} hint="Current filters" />
        <MetricCard
          label="Link / awaiting"
          value={linkCount}
          hint="Not verified booked"
          onClick={() => setQuickFilter("link_sent")}
        />
        <MetricCard
          label="Verified booked"
          value={bookedCount}
          hint="Evidence confirmed"
          tone="up"
          onClick={() => setQuickFilter("verified_booked")}
        />
        <MetricCard
          label="Need human"
          value={handoffCount}
          hint="Handoffs"
          tone="down"
          onClick={() => setQuickFilter("handoff")}
        />
      </section>

      <div className="flex flex-wrap gap-2">
        {quickFilters.map((f) => {
          const count =
            f.key === "all"
              ? undefined
              : whatsappLeads.filter((l) =>
                  f.key === "high_interest"
                    ? l.interest === "High"
                    : matchesQuick(l, f.key),
                ).length;
          return (
            <Button
              key={f.key}
              type="button"
              size="sm"
              variant={quick === f.key ? "default" : "outline"}
              className="rounded-xl"
              onClick={() => setQuickFilter(f.key)}
            >
              {f.label}
              {count !== undefined ? (
                <span className="ml-1 opacity-70">{count}</span>
              ) : null}
            </Button>
          );
        })}
      </div>

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Name, phone, email, source…"
      >
        <Select value={interest} onValueChange={setInterest}>
          <SelectTrigger className="w-full sm:w-40" aria-label="Interest">
            <SelectValue placeholder="Interest" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All interest</SelectItem>
            {(["High", "Medium", "Low", "Unknown"] as InterestLevel[]).map((v) => (
              <SelectItem key={v} value={v}>
                {v}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={market} onValueChange={setMarket}>
          <SelectTrigger className="w-full sm:w-40" aria-label="Market">
            <SelectValue placeholder="Market" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All market</SelectItem>
            {(["UK", "UAE", "UK + UAE", "Undecided"] as MarketFocus[]).map((v) => (
              <SelectItem key={v} value={v}>
                {v}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={rep} onValueChange={setRep}>
          <SelectTrigger className="w-full sm:w-44" aria-label="Assigned rep">
            <SelectValue placeholder="Assigned rep" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All assigned rep</SelectItem>
            {reps.map((r) => (
              <SelectItem key={r} value={r}>
                {r}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterBar>

      {filtered.length === 0 ? (
        <EmptyState
          title="No leads match"
          description="Try clearing filters or widening the search."
          action={
            <Button
              variant="outline"
              className="rounded-xl"
              onClick={() => {
                setSearch("");
                setQuickFilter("all");
                setInterest("all");
                setMarket("all");
                setRep("all");
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <ul className="space-y-3">
          {filtered.map((lead) => (
            <li key={lead.id}>
              <button
                type="button"
                onClick={() => setLocation(`/whatsapp/leads/${lead.id}`)}
                className={cn(
                  "glass-panel flex w-full flex-col gap-3 rounded-2xl p-4 text-left ring-1 ring-white/8 transition-colors hover:bg-white/6 sm:flex-row sm:items-start sm:justify-between",
                )}
              >
                <div className="flex min-w-0 gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
                    {leadInitials(lead.name)}
                  </span>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{lead.name}</span>
                      <LeadStatusBadge status={lead.status} />
                      {lead.inbound ? (
                        <span className="rounded-lg bg-primary/10 px-2 py-0.5 text-[11px] text-primary ring-1 ring-primary/20">
                          Inbound
                        </span>
                      ) : null}
                      {lead.hasConflict ? (
                        <span className="rounded-lg bg-destructive/15 px-2 py-0.5 text-[11px] text-destructive ring-1 ring-destructive/25">
                          Conflict
                        </span>
                      ) : null}
                      {lead.optedOut ? (
                        <span className="rounded-lg bg-muted px-2 py-0.5 text-[11px] text-muted-foreground ring-1 ring-border">
                          Opt-out
                        </span>
                      ) : null}
                      <span className="rounded-lg bg-white/5 px-2 py-0.5 text-[11px] capitalize ring-1 ring-white/10">
                        {lead.completeness} data
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {lead.phone} · {lead.market}
                      {lead.budget != null
                        ? ` · ${formatCurrency(lead.budget)}`
                        : " · Budget TBC"}{" "}
                      · {lead.interest} interest
                      {lead.bookingState !== "none"
                        ? ` · Booking: ${lead.bookingState.replace(/_/g, " ")}`
                        : ""}
                    </p>
                    <p className="text-sm text-muted-foreground line-clamp-2">
                      {lead.conversationSummary}
                    </p>
                  </div>
                </div>
                <div className="shrink-0 space-y-1 text-xs text-muted-foreground sm:text-right">
                  <p>{lead.assignedRep}</p>
                  <p>{lead.source}</p>
                  <p>
                    {lead.lastResponseAt
                      ? formatDateTime(lead.lastResponseAt)
                      : "No response yet"}
                  </p>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
      </>
      )}
    </div>
  );
}
