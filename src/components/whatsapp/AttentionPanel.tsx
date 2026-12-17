import { useMemo, useState } from "react";
import { Link } from "wouter";
import { AlarmClock, ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FilterChip } from "@/components/whatsapp/FilterChip";
import {
  ATTENTION_REASONS,
  matchesTab,
  type AttentionReason,
  type ListTab,
} from "@/lib/inboxModel";
import { attentionInboxHref, type AttentionRow } from "@/lib/overviewModel";
import { cn } from "@/lib/utils";
import { formatWait } from "@/lib/whatsappOps";
import { leadInitialsFromName } from "@/services/whatsappApi";

/** Rows on screen. The panel stays this tall whether 7 or 700 people are waiting. */
export const ATTENTION_PAGE_SIZE = 6;

const REASON_TONE: Record<AttentionReason, string> = {
  handoff: "text-amber-700 dark:text-amber-300",
  overdue: "text-destructive",
  unattended: "text-primary",
  follow_up: "text-muted-foreground",
};

const SCOPES: { id: ListTab; label: string }[] = [
  { id: "all", label: "Everyone" },
  { id: "mine", label: "Mine" },
  { id: "unassigned", label: "Unassigned" },
];

function AttentionItem({ row, now }: { row: AttentionRow; now: number }) {
  const { conversation, reason, reasonLabel } = row;
  const wait = conversation.waitingSince ? formatWait(conversation.waitingSince, now) : "";
  return (
    <li>
      <Link
        href={`/whatsapp/inbox/${encodeURIComponent(conversation.id)}`}
        className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-white/[0.04] focus-visible:bg-white/[0.06] focus-visible:outline-none"
      >
        <span className="relative flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/12 text-[11px] font-semibold text-primary ring-1 ring-primary/20">
          {leadInitialsFromName(conversation.lead.name)}
          {conversation.unread ? (
            <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-primary ring-2 ring-background" aria-label="Unread" />
          ) : null}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-sm font-medium">{conversation.lead.name}</span>
            <span className="shrink-0 text-[11px] text-muted-foreground">
              {conversation.assigneeName ?? "Unassigned"}
            </span>
          </span>
          <span className="block truncate text-xs">
            <span className={REASON_TONE[reason]}>{reasonLabel}</span>
            {conversation.preview ? <span className="text-muted-foreground"> · {conversation.preview}</span> : null}
          </span>
        </span>
        {wait ? (
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ring-1",
              conversation.overdue
                ? "bg-destructive/15 text-destructive ring-destructive/30"
                : "bg-white/[0.06] text-muted-foreground ring-white/10",
            )}
          >
            <AlarmClock className="size-3" aria-hidden />
            {wait}
          </span>
        ) : null}
      </Link>
    </li>
  );
}

/**
 * Needs attention. A short queue is a plain list. Once it outgrows one page it
 * gains an owner filter, a split by reason, paging, and a link that opens the
 * same queue in the inbox.
 */
export function AttentionPanel({
  rows,
  viewerName,
  now,
  className,
}: {
  rows: AttentionRow[];
  viewerName: string | null;
  now: number;
  className?: string;
}) {
  const [scopeChoice, setScope] = useState<ListTab>("all");
  const [reasonChoice, setReason] = useState<AttentionReason | "any">("any");
  const [pageChoice, setPage] = useState(0);

  // The controls are hidden for a short queue, so a leftover choice must not filter it.
  const long = rows.length > ATTENTION_PAGE_SIZE;
  const scope = long ? scopeChoice : "all";

  const scoped = useMemo(
    () => rows.filter((r) => matchesTab(r.conversation, scope, viewerName)),
    [rows, scope, viewerName],
  );
  const counts = useMemo(() => {
    const out: Record<AttentionReason, number> = { handoff: 0, overdue: 0, unattended: 0, follow_up: 0 };
    for (const r of scoped) out[r.reason] += 1;
    return out;
  }, [scoped]);
  // A reason that empties out (or is empty for this owner) falls back to all.
  const reason = long && reasonChoice !== "any" && counts[reasonChoice] > 0 ? reasonChoice : "any";
  const queue = useMemo(
    () => (reason === "any" ? scoped : scoped.filter((r) => r.reason === reason)),
    [scoped, reason],
  );

  const lastPage = Math.max(0, Math.ceil(queue.length / ATTENTION_PAGE_SIZE) - 1);
  const page = Math.min(pageChoice, lastPage);
  const start = page * ATTENTION_PAGE_SIZE;
  const shown = queue.slice(start, start + ATTENTION_PAGE_SIZE);

  const pickReason = (next: AttentionReason | "any") => {
    setReason(next);
    setPage(0);
  };

  return (
    <section
      aria-label="Needs attention"
      className={cn("glass-panel flex min-w-0 flex-col overflow-hidden rounded-2xl ring-1 ring-white/8", className)}
    >
      <div className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-white/8 px-4 py-2.5">
        <h2 className="shrink-0 text-sm leading-6 font-medium text-foreground">Needs attention</h2>
        {rows.length ? (
          <span className="text-xs tabular-nums text-muted-foreground">{scoped.length.toLocaleString()}</span>
        ) : null}
        {long ? (
          <div className="ml-auto flex shrink-0 items-center gap-0.5 rounded-lg bg-white/[0.04] p-0.5 ring-1 ring-white/10" role="group" aria-label="Whose chats">
            {SCOPES.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={scope === s.id}
                onClick={() => {
                  setScope(s.id);
                  setPage(0);
                }}
                className={cn(
                  "rounded-md px-2 py-0.5 text-[11px] font-medium",
                  scope === s.id ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {long && scoped.length > 0 ? (
        <div className="flex shrink-0 flex-wrap gap-1.5 border-b border-white/8 px-4 py-2" aria-label="Reason">
          <FilterChip label="All" count={scoped.length} active={reason === "any"} onClick={() => pickReason("any")} />
          {ATTENTION_REASONS.filter((r) => counts[r.id] > 0).map((r) => (
            <FilterChip
              key={r.id}
              label={r.label}
              count={counts[r.id]}
              active={reason === r.id}
              onClick={() => pickReason(r.id)}
            />
          ))}
        </div>
      ) : null}

      {shown.length === 0 ? (
        <div className="flex flex-1 items-center justify-center px-6 py-10 text-center">
          <p className="text-sm text-muted-foreground">
            {scope === "mine"
              ? "Nothing of yours needs a person right now."
              : scope === "unassigned"
                ? "No unassigned chats need a person right now."
                : "Nothing needs a person right now."}
          </p>
        </div>
      ) : (
        <ul className="jm-scroll min-h-0 flex-1 divide-y divide-white/6 overflow-y-auto">
          {shown.map((row) => (
            <AttentionItem key={row.conversation.id} row={row} now={now} />
          ))}
        </ul>
      )}

      {long && queue.length > 0 ? (
        <div className="flex shrink-0 items-center gap-1 border-t border-white/8 px-4 py-1.5 text-xs text-muted-foreground">
          <span className="tabular-nums">
            {(start + 1).toLocaleString()}–{(start + shown.length).toLocaleString()} of {queue.length.toLocaleString()}
          </span>
          <Button type="button" variant="ghost" size="icon-sm" className="rounded-lg" aria-label="Previous page" disabled={page === 0} onClick={() => setPage(page - 1)}>
            <ChevronLeft className="size-4" />
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" className="rounded-lg" aria-label="Next page" disabled={page >= lastPage} onClick={() => setPage(page + 1)}>
            <ChevronRight className="size-4" />
          </Button>
          <Link href={attentionInboxHref(scope, reason)} className="ml-auto inline-flex shrink-0 items-center gap-1 font-medium text-primary hover:underline">
            Work through in inbox
            <ArrowUpRight className="size-3" aria-hidden />
          </Link>
        </div>
      ) : null}
    </section>
  );
}
