import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/admin/PageHeader";
import { FilterBar } from "@/components/admin/FilterBar";
import { EmptyState } from "@/components/admin/EmptyState";
import { Button } from "@/components/ui/button";
import { AgentsPageSkeleton } from "@/components/whatsapp/AgentsPageSkeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CampaignStatusBadge,
} from "@/components/whatsapp/LeadStatusBadge";
import { InteraktPill } from "@/components/whatsapp/InteraktPill";
import { MiniSpark } from "@/components/whatsapp/WorkerCharts";
import type { CampaignStatus, WhatsAppWebinar } from "@/data/whatsappWorkerMock";
import { ApiError } from "@/lib/apiClient";
import { formatDateTime } from "@/lib/format";
import { fetchWhatsAppWebinars } from "@/services/whatsappApi";

const PAGE_SIZE = 12;

export function WhatsAppWebinarsPage() {
  const [, setLocation] = useLocation();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<string>("all");
  const [mode, setMode] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [webinars, setWebinars] = useState<WhatsAppWebinar[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchWhatsAppWebinars({ limit: 100, offset: 0 });
      setWebinars(result.items);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Unable to load WhatsApp webinars.";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return webinars.filter((w) => {
      if (status !== "all" && w.status !== status) return false;
      if (mode !== "all" && w.outreachMode !== mode) return false;
      if (!q) return true;
      return (
        w.title.toLowerCase().includes(q) ||
        w.market.toLowerCase().includes(q) ||
        w.description.toLowerCase().includes(q)
      );
    });
  }, [webinars, search, status, mode]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage],
  );

  useEffect(() => {
    setPage(1);
  }, [search, status, mode]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Webinars"
        description="Webinar context and relevant lead review - not a campaign builder. Outreach only after relevance approval."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <InteraktPill />
            <Button
              variant="outline"
              size="sm"
              className="rounded-xl"
              disabled={loading}
              onClick={() => void load()}
            >
              Refresh
            </Button>
            <Button
              size="sm"
              className="rounded-xl"
              onClick={() => {
                setLocation("/whatsapp/webinars/new");
              }}
            >
              <Plus className="size-3.5" />
              Add webinar context
            </Button>
          </div>
        }
      />

      {loading ? <AgentsPageSkeleton variant="webinars" /> : null}

      {!loading && error ? (
        <EmptyState
          title="Could not load webinars"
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
          <FilterBar
            search={search}
            onSearchChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            searchPlaceholder="Search webinars..."
          >
            <Select
              value={status}
              onValueChange={(value) => {
                setStatus(value);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-40" aria-label="Status">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {(
                  [
                    "Draft",
                    "Scheduled",
                    "Active",
                    "Completed",
                    "Cancelled",
                  ] as CampaignStatus[]
                ).map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={mode}
              onValueChange={(value) => {
                setMode(value);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-40" aria-label="Outreach mode">
                <SelectValue placeholder="Outreach" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All modes</SelectItem>
                <SelectItem value="Manual">Manual</SelectItem>
                <SelectItem value="Automatic">Automatic</SelectItem>
              </SelectContent>
            </Select>
          </FilterBar>

          {filtered.length === 0 ? (
            <EmptyState
              title="No webinars match"
              description="Adjust filters or create a new webinar campaign."
            />
          ) : (
            <div className="space-y-4">
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {paged.map((w) => (
                  <li key={w.id} className="min-w-0">
                    <Link
                      href={`/whatsapp/webinars/${w.id}`}
                      className="glass-panel flex h-full flex-col gap-3 rounded-2xl p-5 ring-1 ring-white/8 transition-colors hover:bg-white/6"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h2 className="font-serif text-lg font-medium">
                          {w.title}
                        </h2>
                        <CampaignStatusBadge status={w.status} />
                      </div>
                      <p className="text-sm text-muted-foreground line-clamp-2">
                        {w.description}
                      </p>
                      <div className="mt-auto space-y-2">
                        <MiniSpark
                          values={[
                            w.engagement.invited,
                            w.engagement.opened,
                            w.engagement.replied,
                            w.engagement.registered,
                            Math.max(w.engagement.attended, 1),
                          ]}
                        />
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          <span>{w.market}</span>
                          <span>{formatDateTime(w.scheduledAt)}</span>
                          <span>{w.outreachMode}</span>
                          <span>
                            {w.relevantLeadIds.length} relevant -{" "}
                            {w.audience.whatsappEligible} eligible
                          </span>
                          <span>
                            {w.relevanceApproved
                              ? "Relevance approved"
                              : "Approval pending"}
                          </span>
                        </div>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>

              <div className="flex w-full flex-col gap-3 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
                <span>
                  Page {safePage} of {totalPages} · {filtered.length} total ·{" "}
                  {PAGE_SIZE} per page
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-h-10 flex-1 rounded-xl sm:min-h-8 sm:flex-none"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-h-10 flex-1 rounded-xl sm:min-h-8 sm:flex-none"
                    disabled={safePage >= totalPages}
                    onClick={() =>
                      setPage((p) => Math.min(totalPages, p + 1))
                    }
                  >
                    Next
                  </Button>
                </div>
              </div>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
