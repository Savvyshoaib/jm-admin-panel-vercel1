import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { Loader2, Plus, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/admin/PageHeader";

import { EmptyState } from "@/components/admin/EmptyState";
import { Button } from "@/components/ui/button";
import { AgentsPageSkeleton } from "@/components/whatsapp/AgentsPageSkeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AutomationBadge } from "@/components/whatsapp/AutomationBadge";
import { InteraktPill } from "@/components/whatsapp/InteraktPill";
import { OriginBadge } from "@/components/whatsapp/OriginBadge";
import { LeadStatusBadge } from "@/components/whatsapp/LeadStatusBadge";
import { FilterChip } from "@/components/whatsapp/FilterChip";
import { SearchTips } from "@/components/whatsapp/inbox/InboxSearchBar";
import { MetricCard } from "@/components/whatsapp/MetricCard";
import { ResponseSlaControl } from "@/components/whatsapp/ResponseSlaControl";
import type {
  InterestLevel,
  MarketFocus,
  WhatsAppLead,
  WhatsAppWebinar,
} from "@/data/whatsappWorkerMock";
import type { InternalUser } from "@/models";
import { ApiError } from "@/lib/apiClient";
import { buildSearchDoc, matchesParsedSearch, parseSearch, type SearchDoc } from "@/lib/leadSearch";
import { cn } from "@/lib/utils";
import {
  automationMode,
  conversationFlags,
  formatRelativeTime,
  inboxGroup,
  leadChatHref,
  parseApiInstant,
  useNow,
  useReplySla,
  waitingSummary,
  type InboxGroup,
} from "@/lib/whatsappOps";
import {
  campaignLink,
  leadOrigin,
} from "@/lib/whatsappCampaigns";
import {
  createWhatsAppLead,
  fetchAllWhatsAppLeads,
  fetchWhatsAppWebinars,
  leadInitialsFromName,
  leadTeaserText,
} from "@/services/whatsappApi";
import { fetchAgents } from "@/services/usersApi";

type QuickFilter =
  | "all"
  | "unanswered"
  | "overdue"
  | "follow_up"
  | "automated"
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
      "unanswered",
      "overdue",
      "follow_up",
      "automated",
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

const PAGE_SIZES = [25, 50, 100] as const;

type LeadSort = "queue" | "name" | "recent" | "budget";
const LEAD_SORTS: { id: LeadSort; label: string }[] = [
  { id: "queue", label: "Work queue" },
  { id: "recent", label: "Latest activity" },
  { id: "name", label: "Name A–Z" },
  { id: "budget", label: "Budget (high)" },
];

const ACTIVITY_WINDOWS: { id: string; label: string }[] = [
  { id: "24h", label: "Active last 24h" },
  { id: "7d", label: "Active last 7 days" },
  { id: "30d", label: "Active last 30 days" },
  { id: "stale", label: "Quiet 30+ days" },
  { id: "never", label: "Never contacted" },
];

function lastActivityMs(lead: WhatsAppLead): number | null {
  const times = [lead.lastResponseAt, lead.lastContactedAt]
    .map((v) => parseApiInstant(v)?.getTime() ?? null)
    .filter((v): v is number => v != null);
  return times.length ? Math.max(...times) : null;
}

function matchesActivity(lead: WhatsAppLead, window: string, now: number): boolean {
  if (window === "all") return true;
  const at = lastActivityMs(lead);
  if (window === "never") return at == null;
  if (at == null) return window === "stale";
  const age = now - at;
  const DAY = 86_400_000;
  if (window === "24h") return age <= DAY;
  if (window === "7d") return age <= 7 * DAY;
  if (window === "30d") return age <= 30 * DAY;
  return age > 30 * DAY;
}

const conversationFilters: { key: QuickFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "unanswered", label: "Needs reply" },
  { key: "overdue", label: "Overdue" },
  { key: "follow_up", label: "Follow-ups" },
  { key: "handoff", label: "Human takeover" },
  { key: "automated", label: "Joe replying" },
];

const pipelineFilters: { key: QuickFilter; label: string }[] = [
  { key: "inbound", label: "Inbound / new" },
  { key: "high_intent", label: "High intent" },
  { key: "link_sent", label: "Link / awaiting" },
  { key: "verified_booked", label: "Verified booked" },
  { key: "active", label: "Active" },
  { key: "opt_out", label: "Opt-out" },
  { key: "conflict", label: "Conflicts" },
  { key: "partial", label: "Partial data" },
  { key: "no_response", label: "No response" },
  { key: "not_contacted", label: "Not contacted" },
];

const groupLabel: Record<InboxGroup, string> = {
  overdue: "Overdue replies",
  unanswered: "Unanswered",
  handoff: "Human takeover",
  follow_up: "Follow-ups due",
  automated: "Joe is replying",
  other: "Rest of the pool",
};

const groupRank: Record<InboxGroup, number> = {
  overdue: 0,
  unanswered: 1,
  handoff: 2,
  follow_up: 3,
  automated: 4,
  other: 5,
};

function matchesQuick(
  lead: WhatsAppLead,
  quick: QuickFilter,
  slaMinutes: number,
  now: number,
): boolean {
  const flags = conversationFlags(lead, slaMinutes, now);
  if (quick === "overdue") return flags.overdue;
  if (quick === "unanswered") return flags.unanswered;
  if (quick === "follow_up") return flags.followUpDue;
  if (quick === "automated") return inboxGroup(lead, slaMinutes, now) === "automated";
  if (quick === "handoff") return flags.handoff;
  const status = lead.status;
  switch (quick) {
    case "high_intent":
      return status === "High Intent" || status === "Link Sent";
    case "active":
      return status === "Active Conversation";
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

export function WhatsAppLeadsPage() {
  const [, setLocation] = useLocation();
  const [slaMinutes] = useReplySla();
  const now = useNow();
  const [search, setSearch] = useState("");
  const [quick, setQuick] = useState<QuickFilter>(readQuickFromSearch);
  const [interest, setInterest] = useState<string>("all");
  const [market, setMarket] = useState<string>("all");
  const [rep, setRep] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(PAGE_SIZES[0]);
  const [booking, setBooking] = useState("all");
  const [mode, setMode] = useState("all");
  const [activity, setActivity] = useState("all");
  const [sort, setSort] = useState<LeadSort>("queue");
  const [poolTruncated, setPoolTruncated] = useState(false);
  const [poolTotal, setPoolTotal] = useState(0);
  const [leads, setLeads] = useState<WhatsAppLead[]>([]);
  const [webinars, setWebinars] = useState<WhatsAppWebinar[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [agents, setAgents] = useState<InternalUser[]>([]);
  const [loadingAgents, setLoadingAgents] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: "",
    phone: "",
    email: "",
    source: "",
    market: "UK",
    budget: "",
    assignedRep: "",
  });

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [result, webinarRes] = await Promise.all([
        fetchAllWhatsAppLeads(),
        fetchWhatsAppWebinars({ limit: 50, offset: 0 }).catch(() => ({
          items: [] as WhatsAppWebinar[],
        })),
      ]);
      setLeads(result.items);
      setPoolTruncated(result.truncated);
      setPoolTotal(result.total);
      setWebinars(webinarRes.items);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Unable to load WhatsApp leads.";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (!createOpen) return;
    let cancelled = false;
    setLoadingAgents(true);
    // Assigned rep = agents only (not super_admin / viewer).
    void fetchAgents()
      .then(({ items }) => {
        if (cancelled) return;
        setAgents(
          items
            .filter(
              (u) =>
                u.role === "agent" &&
                (u.status === "active" || u.status === "invited"),
            )
            .sort((a, b) =>
              a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
            ),
        );
      })
      .catch(() => {
        if (!cancelled) {
          setAgents([]);
          toast.error("Unable to load agents.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingAgents(false);
      });
    return () => {
      cancelled = true;
    };
  }, [createOpen]);

  const handoffCount = leads.filter((l) =>
    matchesQuick(l, "handoff", slaMinutes, now),
  ).length;
  const linkCount = leads.filter((l) =>
    matchesQuick(l, "link_sent", slaMinutes, now),
  ).length;
  const bookedCount = leads.filter((l) =>
    matchesQuick(l, "verified_booked", slaMinutes, now),
  ).length;
  const replyCount = leads.filter((l) =>
    matchesQuick(l, "unanswered", slaMinutes, now),
  ).length;

  const reps = useMemo(
    () => [...new Set(leads.map((l) => l.assignedRep).filter(Boolean))].sort(),
    [leads],
  );

  const assignableReps = useMemo(
    () =>
      agents
        .map((agent) => agent.name.trim())
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" })),
    [agents],
  );

  const parsedSearch = useMemo(() => parseSearch(search), [search]);
  const searchDocs = useMemo(() => {
    const docs = new Map<string, SearchDoc>();
    for (const lead of leads) {
      const f = conversationFlags(lead, slaMinutes, now);
      const flags: string[] = [];
      if (f.overdue) flags.push("overdue");
      if (f.unanswered) flags.push("unanswered");
      if (f.followUpDue) flags.push("followup");
      if (f.handoff) flags.push("handoff", "person");
      if (f.mode === "active") flags.push("joe");
      docs.set(lead.id, buildSearchDoc(lead, { flags }));
    }
    return docs;
  }, [leads, slaMinutes, now]);

  const filtered = useMemo(() => {
    const rows = leads.filter((lead) => {
      if (quick === "high_interest" && lead.interest !== "High") return false;
      if (!matchesQuick(lead, quick, slaMinutes, now)) return false;
      if (interest !== "all" && lead.interest !== interest) return false;
      if (market !== "all" && lead.market !== market) return false;
      if (rep !== "all" && lead.assignedRep !== rep) return false;
      if (booking !== "all" && lead.bookingState !== booking) return false;
      if (mode !== "all" && automationMode(lead) !== mode) return false;
      if (!matchesActivity(lead, activity, now)) return false;
      const doc = searchDocs.get(lead.id);
      return doc ? matchesParsedSearch(doc, parsedSearch) : true;
    });
    const byName = (a: WhatsAppLead, b: WhatsAppLead) => a.name.localeCompare(b.name);
    return rows.sort((a, b) => {
      if (sort === "name") return byName(a, b);
      if (sort === "recent") return (lastActivityMs(b) ?? 0) - (lastActivityMs(a) ?? 0) || byName(a, b);
      if (sort === "budget") return (b.budget ?? -1) - (a.budget ?? -1) || byName(a, b);
      const rank =
        groupRank[inboxGroup(a, slaMinutes, now)] -
        groupRank[inboxGroup(b, slaMinutes, now)];
      return rank !== 0 ? rank : byName(a, b);
    });
  }, [leads, searchDocs, parsedSearch, quick, interest, market, rep, booking, mode, activity, sort, slaMinutes, now]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = useMemo(
    () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filtered, safePage, pageSize],
  );

  useEffect(() => {
    setPage(1);
  }, [search, quick, interest, market, rep, booking, mode, activity, sort, pageSize]);

  const setQuickFilter = (key: QuickFilter) => {
    setQuick(key);
    const url =
      key === "all" ? "/whatsapp/leads" : `/whatsapp/leads?filter=${key}`;
    window.history.replaceState(null, "", url);
  };

  const submitCreateLead = async () => {
    if (!createForm.name.trim() || !createForm.phone.trim()) {
      toast.error("Name and phone are required.");
      return;
    }
    setCreating(true);
    try {
      const budgetRaw = createForm.budget.trim();
      const budget =
        budgetRaw === "" ? undefined : Number(budgetRaw.replace(/,/g, ""));
      const result = await createWhatsAppLead({
        name: createForm.name.trim(),
        phone: createForm.phone.trim(),
        email: createForm.email.trim() || undefined,
        source: createForm.source.trim() || undefined,
        market: createForm.market || undefined,
        budget: Number.isFinite(budget) ? budget : undefined,
        assignedRep: createForm.assignedRep.trim() || undefined,
        consent: {
          source: createForm.source.trim() || "Admin create",
          capturedAt: new Date().toISOString(),
        },
      });
      toast.success(result.message);
      setCreateOpen(false);
      setCreateForm({
        name: "",
        phone: "",
        email: "",
        source: "",
        market: "UK",
        budget: "",
        assignedRep: "",
      });
      if (result.lead.id) {
        setLocation(leadChatHref(result.lead.id));
        return;
      }
      await load();
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Unable to create lead.",
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Leads"
        description="Every WhatsApp conversation in one place. Open a lead to reply."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <InteraktPill />
            <Button
              variant="ghost"
              size="icon"
              className="size-8 rounded-xl"
              aria-label="Refresh leads"
              title="Refresh"
              disabled={loading}
              onClick={() => void load()}
            >
              <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
            </Button>
            <Button
              size="sm"
              className="rounded-xl"
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="size-3.5" />
              Add lead
            </Button>
          </div>
        }
      />

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="rounded-2xl sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Create lead</DialogTitle>
            <DialogDescription>
              Add a lead to Joe’s WhatsApp pool.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="create-name">Name</Label>
              <Input
                id="create-name"
                className="rounded-xl"
                value={createForm.name}
                onChange={(e) =>
                  setCreateForm((prev) => ({ ...prev, name: e.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="create-phone">Phone</Label>
              <Input
                id="create-phone"
                className="rounded-xl"
                placeholder="+4477…"
                value={createForm.phone}
                onChange={(e) =>
                  setCreateForm((prev) => ({ ...prev, phone: e.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="create-email">Email</Label>
              <Input
                id="create-email"
                className="rounded-xl"
                value={createForm.email}
                onChange={(e) =>
                  setCreateForm((prev) => ({ ...prev, email: e.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="create-source">Source</Label>
              <Input
                id="create-source"
                className="rounded-xl"
                value={createForm.source}
                onChange={(e) =>
                  setCreateForm((prev) => ({ ...prev, source: e.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label>Market</Label>
              <Select
                value={createForm.market}
                onValueChange={(value) =>
                  setCreateForm((prev) => ({ ...prev, market: value }))
                }
              >
                <SelectTrigger className="rounded-xl">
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
              <Label htmlFor="create-budget">Budget</Label>
              <Input
                id="create-budget"
                className="rounded-xl"
                inputMode="numeric"
                value={createForm.budget}
                onChange={(e) =>
                  setCreateForm((prev) => ({ ...prev, budget: e.target.value }))
                }
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Assigned rep</Label>
              <Select
                value={createForm.assignedRep || "none"}
                onValueChange={(value) =>
                  setCreateForm((prev) => ({
                    ...prev,
                    assignedRep: value === "none" ? "" : value,
                  }))
                }
                disabled={creating || loadingAgents}
              >
                <SelectTrigger className="rounded-xl" aria-label="Assigned rep">
                  <SelectValue
                    placeholder={
                      loadingAgents ? "Loading reps…" : "Select assigned rep"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {assignableReps.map((name) => (
                    <SelectItem key={name} value={name}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {!loadingAgents && assignableReps.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">
                  No agents found. Invite an agent under Admin → Users.
                </p>
              ) : null}
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="rounded-xl"
              disabled={creating}
              onClick={() => setCreateOpen(false)}
            >
              Cancel
            </Button>
            <Button
              className="rounded-xl"
              disabled={creating}
              onClick={() => void submitCreateLead()}
            >
              {creating ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Plus className="size-3.5" />
              )}
              {creating ? "Creating…" : "Create lead"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {loading ? <AgentsPageSkeleton variant="leads" /> : null}

      {!loading && error ? (
        <EmptyState
          title="Could not load leads"
          description={error}
          action={
            <Button className="rounded-xl" onClick={() => void load()}>
              Retry
            </Button>
          }
        />
      ) : null}

      {!loading && !error ? (
        <>
          <section
            aria-label="Lead pool"
            className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-5"
          >
            <MetricCard
              label="In pool"
              value={leads.length}
              hint="All leads"
              onClick={() => setQuickFilter("all")}
            />
            <MetricCard
              label="Needs reply"
              value={replyCount}
              hint="Lead spoke last"
              tone="down"
              onClick={() => setQuickFilter("unanswered")}
            />
            <MetricCard
              label="Human takeover"
              value={handoffCount}
              hint="Joe is paused"
              tone="down"
              onClick={() => setQuickFilter("handoff")}
            />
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
          </section>

          <section
            aria-label="Lead list"
            className="glass-panel overflow-hidden rounded-2xl ring-1 ring-white/8"
          >
            <div className="space-y-3 border-b border-white/8 p-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div
                  className="flex flex-wrap gap-1.5"
                  aria-label="Conversation queues"
                >
                  {conversationFilters.map((f) => (
                    <FilterChip
                      key={f.key}
                      active={quick === f.key}
                      label={f.label}
                      count={
                        f.key === "all"
                          ? leads.length
                          : leads.filter((l) =>
                              matchesQuick(l, f.key, slaMinutes, now),
                            ).length
                      }
                      onClick={() => setQuickFilter(f.key)}
                    />
                  ))}
                </div>
                <ResponseSlaControl className="shrink-0" />
              </div>

              <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
                <div className="relative min-w-0 flex-1">
                  <Search
                    aria-hidden
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  />
                  <Input
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Name, phone, email, owner:alex, is:overdue…"
                    className="h-9 rounded-xl pl-9 pr-10"
                    aria-label="Search leads"
                  />
                  <div className="absolute right-1 top-1/2 -translate-y-1/2">
                    <SearchTips search={search} onSearch={setSearch} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                  <Select
                    value={
                      pipelineFilters.some((f) => f.key === quick) ? quick : "any"
                    }
                    onValueChange={(value) =>
                      setQuickFilter(value === "any" ? "all" : (value as QuickFilter))
                    }
                  >
                    <SelectTrigger
                      className="h-9 w-full rounded-xl text-xs sm:w-40"
                      aria-label="Pipeline stage"
                    >
                      <SelectValue placeholder="Stage" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="any">All stages</SelectItem>
                      {pipelineFilters.map((f) => (
                        <SelectItem key={f.key} value={f.key}>
                          {f.label} (
                          {
                            leads.filter((l) =>
                              matchesQuick(l, f.key, slaMinutes, now),
                            ).length
                          }
                          )
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select
                    value={interest}
                    onValueChange={(value) => {
                      setInterest(value);
                      setPage(1);
                    }}
                  >
                    <SelectTrigger
                      className="h-9 w-full rounded-xl text-xs sm:w-36"
                      aria-label="Interest"
                    >
                      <SelectValue placeholder="Interest" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All interest</SelectItem>
                      {(
                        ["High", "Medium", "Low", "Unknown"] as InterestLevel[]
                      ).map((v) => (
                        <SelectItem key={v} value={v}>
                          {v}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select
                    value={market}
                    onValueChange={(value) => {
                      setMarket(value);
                      setPage(1);
                    }}
                  >
                    <SelectTrigger
                      className="h-9 w-full rounded-xl text-xs sm:w-36"
                      aria-label="Market"
                    >
                      <SelectValue placeholder="Market" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All markets</SelectItem>
                      {(
                        ["UK", "UAE", "UK + UAE", "Undecided"] as MarketFocus[]
                      ).map((v) => (
                        <SelectItem key={v} value={v}>
                          {v}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select
                    value={rep}
                    onValueChange={(value) => {
                      setRep(value);
                      setPage(1);
                    }}
                  >
                    <SelectTrigger
                      className="h-9 w-full rounded-xl text-xs sm:w-40"
                      aria-label="Assigned rep"
                    >
                      <SelectValue placeholder="Assigned rep" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All reps</SelectItem>
                      {reps.map((r) => (
                        <SelectItem key={r} value={r}>
                          {r}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={booking} onValueChange={setBooking}>
                    <SelectTrigger className="h-9 w-full rounded-xl text-xs sm:w-36" aria-label="Booking">
                      <SelectValue placeholder="Booking" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Any booking</SelectItem>
                      <SelectItem value="none">No booking</SelectItem>
                      <SelectItem value="link_sent">Link sent</SelectItem>
                      <SelectItem value="awaiting">Awaiting</SelectItem>
                      <SelectItem value="verified">Verified</SelectItem>
                      <SelectItem value="invalid_link">Invalid link</SelectItem>
                      <SelectItem value="cancelled">Cancelled</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={mode} onValueChange={setMode}>
                    <SelectTrigger className="h-9 w-full rounded-xl text-xs sm:w-40" aria-label="Who is replying">
                      <SelectValue placeholder="Who is replying" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Anyone replying</SelectItem>
                      <SelectItem value="active">Joe replying</SelectItem>
                      <SelectItem value="human">Person in control</SelectItem>
                      <SelectItem value="paused">Paused</SelectItem>
                      <SelectItem value="blocked">Do not message</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={activity} onValueChange={setActivity}>
                    <SelectTrigger className="h-9 w-full rounded-xl text-xs sm:w-40" aria-label="Last activity">
                      <SelectValue placeholder="Last activity" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Any activity</SelectItem>
                      {ACTIVITY_WINDOWS.map((w) => (
                        <SelectItem key={w.id} value={w.id}>
                          {w.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={sort} onValueChange={(v) => setSort(v as LeadSort)}>
                    <SelectTrigger className="h-9 w-full rounded-xl text-xs sm:w-36" aria-label="Sort">
                      <SelectValue placeholder="Sort" />
                    </SelectTrigger>
                    <SelectContent>
                      {LEAD_SORTS.map((o) => (
                        <SelectItem key={o.id} value={o.id}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            {filtered.length === 0 ? (
              <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
                <p className="text-sm font-medium">No leads match</p>
                <p className="text-xs text-muted-foreground">
                  {leads.length === 0
                    ? "No WhatsApp leads in the pool yet."
                    : "Try clearing filters or widening the search."}
                </p>
                {leads.length > 0 ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded-xl"
                    onClick={() => {
                      setSearch("");
                      setQuickFilter("all");
                      setInterest("all");
                      setMarket("all");
                      setRep("all");
                      setBooking("all");
                      setMode("all");
                      setActivity("all");
                      setPage(1);
                    }}
                  >
                    Clear filters
                  </Button>
                ) : null}
              </div>
            ) : (
              <>
                <div className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,1.4fr)_minmax(0,1fr)_auto] gap-4 border-b border-white/6 bg-white/[0.02] px-4 py-2 text-[10px] font-medium uppercase tracking-wider text-muted-foreground md:grid">
                  <span>Lead</span>
                  <span>Campaign</span>
                  <span>Last activity</span>
                  <span className="w-32 text-right">Automation</span>
                </div>
                <ul className="divide-y divide-white/6">
                  {paged.map((lead, index) => {
                    const group = inboxGroup(lead, slaMinutes, now);
                    const previous =
                      index > 0
                        ? inboxGroup(paged[index - 1]!, slaMinutes, now)
                        : null;
                    const wait = waitingSummary(lead, slaMinutes, now);
                    return (
                      <li key={lead.id}>
                        {sort === "queue" && group !== previous ? (
                          <p className="border-b border-white/6 bg-white/[0.015] px-4 py-1.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                            {groupLabel[group]}
                          </p>
                        ) : null}
                        <Link
                          href={leadChatHref(lead.id)}
                          className="grid gap-3 px-4 py-3 transition-colors hover:bg-white/[0.04] md:grid-cols-[minmax(0,2.2fr)_minmax(0,1.4fr)_minmax(0,1fr)_auto] md:items-center md:gap-4"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/12 text-[11px] font-semibold text-primary ring-1 ring-primary/20">
                              {leadInitialsFromName(lead.name)}
                            </span>
                            <div className="min-w-0">
                              <div className="flex min-w-0 items-center gap-2">
                                <span className="truncate text-sm font-medium">
                                  {lead.name}
                                </span>
                                <LeadStatusBadge status={lead.status} />
                              </div>
                              <p className="truncate text-xs text-muted-foreground">
                                {leadTeaserText(lead)}
                              </p>
                            </div>
                          </div>
                          <div className="flex min-w-0 items-center gap-2 md:block md:space-y-1">
                            <OriginBadge origin={leadOrigin(lead, webinars)} />
                            <p className="truncate text-xs text-muted-foreground">
                              {campaignLink(lead, webinars).label}
                            </p>
                          </div>
                          <div className="min-w-0 text-xs">
                            <p
                              className={cn(
                                "truncate",
                                group === "overdue"
                                  ? "text-destructive"
                                  : group === "unanswered"
                                    ? "text-primary"
                                    : "text-foreground",
                              )}
                            >
                              {wait ||
                                (lead.lastResponseAt
                                  ? `Replied ${formatRelativeTime(lead.lastResponseAt, now)}`
                                  : "No reply yet")}
                            </p>
                            <p className="truncate text-muted-foreground">
                              {lead.assignedRep || "Unassigned"}
                            </p>
                          </div>
                          <div className="flex md:w-32 md:justify-end">
                            <AutomationBadge mode={automationMode(lead)} />
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>

                <div className="flex flex-col gap-3 border-t border-white/8 px-4 py-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
                  <span>
                    Showing {((safePage - 1) * pageSize + 1).toLocaleString()}–
                    {Math.min(safePage * pageSize, filtered.length).toLocaleString()} of{" "}
                    {filtered.length.toLocaleString()}
                    {filtered.length !== leads.length
                      ? ` (${leads.length.toLocaleString()} in pool)`
                      : ""}
                    {poolTruncated ? (
                      <span className="ml-2 text-amber-300">
                        Loaded {leads.length.toLocaleString()} of {poolTotal.toLocaleString()}. Narrow with search.
                      </span>
                    ) : null}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-1.5">
                      Rows
                      <select
                        value={pageSize}
                        onChange={(e) => setPageSize(Number(e.target.value))}
                        aria-label="Rows per page"
                        className="glass-input h-8 rounded-lg border border-input px-1.5 text-xs"
                      >
                        {PAGE_SIZES.map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </label>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 rounded-xl"
                      disabled={safePage <= 1}
                      onClick={() => setPage(1)}
                      aria-label="First page"
                    >
                      First
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 rounded-xl"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      Previous
                    </Button>
                    <label className="flex items-center gap-1 tabular-nums">
                      <input
                        type="number"
                        min={1}
                        max={totalPages}
                        value={safePage}
                        aria-label="Page number"
                        onChange={(e) => {
                          const n = Number(e.target.value);
                          if (Number.isFinite(n)) setPage(Math.min(totalPages, Math.max(1, Math.floor(n))));
                        }}
                        className="glass-input h-8 w-14 rounded-lg border border-input px-1.5 text-center text-xs"
                      />
                      / {totalPages.toLocaleString()}
                    </label>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 rounded-xl"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    >
                      Next
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 rounded-xl"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage(totalPages)}
                      aria-label="Last page"
                    >
                      Last
                    </Button>
                  </div>
                </div>
              </>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
