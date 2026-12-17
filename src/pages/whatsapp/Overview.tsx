import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import {
  AlarmClock,
  ArrowUpRight,
  Bot,
  HandHelping,
  Inbox,
  MessageSquare,
  RefreshCw,
  UserRound,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/admin/EmptyState";
import { Button } from "@/components/ui/button";
import { AgentsPageSkeleton } from "@/components/whatsapp/AgentsPageSkeleton";
import { AttentionPanel } from "@/components/whatsapp/AttentionPanel";
import { useAuth } from "@/contexts/AuthContext";
import type { WhatsAppLead, WhatsAppWebinar } from "@/data/whatsappWorkerMock";
import { ApiError } from "@/lib/apiClient";
import { buildConversation } from "@/lib/inboxModel";
import { useInboxState } from "@/lib/inboxState";
import {
  agentWorkload,
  attentionFeed,
  overviewCounters,
  PRESENCE_COPY,
} from "@/lib/overviewModel";
import { cn } from "@/lib/utils";
import { formatRelativeTime, useNow, useReplySla } from "@/lib/whatsappOps";
import type { InternalUser } from "@/models";
import { fetchAgents } from "@/services/usersApi";
import { fetchAllWhatsAppLeads, fetchWhatsAppWebinars, leadInitialsFromName } from "@/services/whatsappApi";
import {
  invalidateWhatsAppChannelStatus,
  loadWhatsAppChannelStatus,
  useWhatsAppChannelStatus,
} from "@/services/whatsappChannelStatus";

const REFRESH_MS = 30_000;

function todayLabel(): string {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());
}

/* ---------- Counters (Chatwoot "Open / Unattended / Unassigned" tiles) ---------- */

function Counter({
  label,
  value,
  href,
  icon: Icon,
  tone = "neutral",
}: {
  label: string;
  value: number;
  href: string;
  icon: typeof Inbox;
  tone?: "neutral" | "warn" | "danger" | "joe";
}) {
  const [, setLocation] = useLocation();
  const active = value > 0;
  return (
    <button
      type="button"
      onClick={() => setLocation(href)}
      className={cn(
        "glass-panel dash-card group flex flex-col gap-2 rounded-2xl px-4 py-3.5 text-left ring-1 ring-white/8 transition-colors hover:bg-white/6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
        active && tone === "danger" && "ring-destructive/30",
        active && tone === "warn" && "ring-amber-500/30",
      )}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="label-eyebrow text-[10px]">{label}</span>
        <ArrowUpRight className="ml-auto size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
        <Icon
          className={cn(
            "size-3.5 shrink-0",
            tone === "danger" && active ? "text-destructive" : tone === "warn" && active ? "text-amber-300" : tone === "joe" ? "text-emerald-300" : "text-primary/80",
          )}
          aria-hidden
        />
      </span>
      <span
        className={cn(
          "font-serif text-3xl leading-none tabular-nums tracking-tight",
          active && tone === "danger" && "text-destructive",
          active && tone === "warn" && "text-amber-200",
        )}
      >
        {value.toLocaleString()}
      </span>
    </button>
  );
}

/* ---------- Panels ---------- */

function Panel({
  title,
  action,
  children,
  className,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("glass-panel flex min-w-0 flex-col overflow-hidden rounded-2xl ring-1 ring-white/8", className)}>
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/8 px-4 py-3">
        <h2 className="min-w-0 truncate text-sm font-medium text-foreground">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function PanelLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary hover:underline">
      {children}
      <ArrowUpRight className="size-3" aria-hidden />
    </Link>
  );
}

function PanelEmpty({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 items-center justify-center px-6 py-10 text-center">
      <p className="text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

/* ---------- Page ---------- */


export function WhatsAppOverviewPage() {
  const { user } = useAuth();
  const viewerName = user?.name ?? null;
  const [slaMinutes] = useReplySla();
  const now = useNow();
  const inbox = useInboxState();
  const { status: channel } = useWhatsAppChannelStatus();

  const [leads, setLeads] = useState<WhatsAppLead[]>([]);
  const [poolTotal, setPoolTotal] = useState(0);
  const [webinars, setWebinars] = useState<WhatsAppWebinar[]>([]);
  const [agents, setAgents] = useState<InternalUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    setError(null);
    invalidateWhatsAppChannelStatus();
    const statusPromise = loadWhatsAppChannelStatus({ force: true }).catch(() => null);
    const agentsPromise = fetchAgents()
      .then(({ items }) => setAgents(items))
      .catch(() => undefined);
    try {
      const [leadsRes, webinarsRes] = await Promise.all([
        fetchAllWhatsAppLeads(),
        fetchWhatsAppWebinars({ limit: 50, offset: 0 }).catch(() => ({ items: [] as WhatsAppWebinar[] })),
      ]);
      setLeads(leadsRes.items);
      setPoolTotal(leadsRes.total || leadsRes.items.length);
      setWebinars(webinarsRes.items);
      setUpdatedAt(Date.now());
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : err instanceof Error ? err.message : "Unable to load WhatsApp overview.";
      setError(message);
      if (!silent) toast.error(message);
    } finally {
      await Promise.all([statusPromise, agentsPromise]);
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void load();
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(true);
    }, REFRESH_MS);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const conversations = useMemo(
    () => leads.map((lead) => buildConversation(lead, { webinars, overrides: inbox.overrides[lead.id], slaMinutes, now })),
    [leads, webinars, inbox.overrides, slaMinutes, now],
  );
  const counters = useMemo(() => overviewCounters(conversations), [conversations]);
  const feed = useMemo(() => attentionFeed(conversations), [conversations]);
  const board = useMemo(() => agentWorkload(conversations, agents, viewerName), [conversations, agents, viewerName]);
  const joeOverdue = useMemo(() => conversations.filter((c) => c.status === "pending" && c.overdue).length, [conversations]);

  if (loading) return <AgentsPageSkeleton variant="overview" />;

  if (error && leads.length === 0) {
    return (
      <EmptyState
        title="Could not load WhatsApp overview"
        description={error}
        action={
          <Button className="rounded-xl" onClick={() => void load()}>
            Retry
          </Button>
        }
      />
    );
  }

  const live = counters.open + counters.pending;
  const channelOk = channel?.connected ?? null;

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h1 className="font-serif text-2xl tracking-tight text-foreground sm:text-[1.85rem]">Overview</h1>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground sm:text-sm">
            <span>{todayLabel()}</span>
            <span aria-hidden>·</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="relative flex size-2">
                {channelOk !== false ? (
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                ) : null}
                <span className={cn("relative inline-flex size-2 rounded-full", channelOk === false ? "bg-destructive" : "bg-emerald-400")} />
              </span>
              {live.toLocaleString()} live {live === 1 ? "conversation" : "conversations"}
            </span>
            {updatedAt ? (
              <>
                <span aria-hidden>·</span>
                <span>{refreshing ? "Refreshing…" : `Updated ${formatRelativeTime(new Date(updatedAt).toISOString(), now).toLowerCase()}`}</span>
              </>
            ) : null}
            {poolTotal > leads.length ? (
              <>
                <span aria-hidden>·</span>
                <span>first {leads.length} of {poolTotal} leads</span>
              </>
            ) : null}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" className="rounded-xl" asChild>
            <Link href="/whatsapp/inbox">
              <Inbox className="size-3.5" /> Open inbox
            </Link>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 rounded-xl"
            aria-label="Refresh overview"
            title="Refresh"
            disabled={refreshing}
            onClick={() => void load(true)}
          >
            <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} />
          </Button>
        </div>
      </div>

      {channel && !channel.connected ? (
        <div role="status" className="flex items-center gap-3 rounded-2xl bg-amber-500/10 px-4 py-3 ring-1 ring-amber-500/30">
          <WifiOff className="size-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden />
          <p className="text-sm">
            <span className="font-medium">{channel.provider} channel offline.</span>{" "}
            <span className="text-muted-foreground">Inbound WhatsApp and Joe's replies are paused until it reconnects.</span>
          </p>
        </div>
      ) : null}

      {/* Call to action: who needs a person, and who is on shift */}
      <div className="grid gap-3 lg:grid-cols-[1.45fr_1fr]">
        <AttentionPanel rows={feed} viewerName={viewerName} now={now} className="lg:h-[31rem]" />

        <Panel
          title="Consultants"
          action={<PanelLink href="/admin/users">Manage</PanelLink>}
          className="h-[28rem] lg:h-[31rem]"
        >
          <div className="flex items-center gap-3 border-b border-white/8 px-4 py-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/25">
              <Bot className="size-4" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">Joe</span>
              <span className="block truncate text-xs text-muted-foreground">
                {channelOk === false ? "Channel offline, replies paused" : `Handling ${counters.pending.toLocaleString()} ${counters.pending === 1 ? "chat" : "chats"}`}
                {joeOverdue > 0 ? ` · ${joeOverdue.toLocaleString()} overdue` : ""}
              </span>
            </span>
            <span className={cn("size-2 shrink-0 rounded-full", channelOk === false ? "bg-destructive" : "bg-emerald-400")} aria-hidden />
          </div>
          {board.length === 0 ? (
            <PanelEmpty>No consultants in the directory yet.</PanelEmpty>
          ) : (
            <div className="jm-scroll min-h-0 flex-1 overflow-y-auto overscroll-y-contain">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-background/80 text-[10px] uppercase tracking-wider text-muted-foreground backdrop-blur">
                  <tr>
                    <th className="px-4 py-1.5 text-left font-medium">Consultant</th>
                    <th className="px-2 py-1.5 text-right font-medium" title="Chats they own">Open</th>
                    <th className="px-2 py-1.5 text-right font-medium" title="Lead waiting on a reply">Waiting</th>
                    <th className="px-4 py-1.5 text-right font-medium" title="Past the reply alert">Overdue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6">
                  {board.map((row) => (
                    <tr key={row.id} className="transition-colors hover:bg-white/[0.04]">
                      <td className="px-4 py-2">
                        <Link
                          href={`/whatsapp/inbox?assignee=${encodeURIComponent(row.name)}`}
                          className="flex min-w-0 items-center gap-2.5"
                        >
                          <span className="relative flex size-7 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-[10px] font-semibold uppercase ring-1 ring-white/10">
                            {leadInitialsFromName(row.name)}
                            <span className={cn("absolute -right-0.5 -bottom-0.5 size-2 rounded-full ring-2 ring-background", PRESENCE_COPY[row.presence].dot)} aria-label={PRESENCE_COPY[row.presence].label} />
                          </span>
                          <span className="min-w-0 truncate text-sm font-medium">
                            {row.name}
                            {row.isViewer ? <span className="ml-1 text-[10px] font-normal text-muted-foreground">(you)</span> : null}
                          </span>
                        </Link>
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">{row.open}</td>
                      <td className={cn("px-2 py-2 text-right tabular-nums", row.unattended > 0 && "text-amber-200")}>{row.unattended}</td>
                      <td className={cn("px-4 py-2 text-right tabular-nums", row.overdue > 0 && "font-semibold text-destructive")}>{row.overdue}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>


      {/* Counters, second so the call to action stays on top */}
      <section aria-label="Live counters">
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-5">
          <Counter
            label="With a person"
            value={counters.open}
            href="/whatsapp/inbox?status=open"
            icon={HandHelping}
            tone="warn"
          />
          <Counter
            label="With Joe"
            value={counters.pending}
            href="/whatsapp/inbox?status=pending"
            icon={Bot}
            tone="joe"
          />
          <Counter
            label="Unattended"
            value={counters.unattended}
            href="/whatsapp/inbox?folder=unattended"
            icon={MessageSquare}
            tone="warn"
          />
          <Counter
            label="Overdue"
            value={counters.overdue}
            href="/whatsapp/inbox?folder=overdue"
            icon={AlarmClock}
            tone="danger"
          />
          <Counter
            label="Unassigned"
            value={counters.unassigned}
            href="/whatsapp/inbox?tab=unassigned"
            icon={UserRound}
          />
        </div>
      </section>

    </div>
  );
}
