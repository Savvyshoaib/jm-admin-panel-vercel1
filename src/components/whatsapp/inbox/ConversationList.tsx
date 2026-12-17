import { useEffect, useRef, useState } from "react";
import {
  ArrowUpDown,
  Check,
  CornerUpLeft,
  Filter,
  Loader2,
  PanelLeftOpen,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InboxSearchBar } from "@/components/whatsapp/inbox/InboxSearchBar";
import type {
  AdvancedFilters,
  Conversation,
  ListTab,
  SortId,
  StatusFilter,
} from "@/lib/inboxModel";
import { STATUS_COPY } from "@/lib/inboxModel";
import { formatRelativeTime, formatWait } from "@/lib/whatsappOps";
import { cn } from "@/lib/utils";
import { leadInitialsFromName } from "@/services/whatsappApi";

const STATUS_FILTERS: { id: StatusFilter; label: string }[] = [
  { id: "all", label: "All statuses" },
  { id: "open", label: "With a person" },
  { id: "pending", label: "With Joe" },
  { id: "snoozed", label: "Snoozed" },
  { id: "resolved", label: "Resolved" },
];

const SORTS: { id: SortId; label: string }[] = [
  { id: "latest", label: "Last activity" },
  { id: "waiting", label: "Waiting longest" },
  { id: "priority", label: "Priority" },
  { id: "attention", label: "Most urgent" },
];

const STATUS_DOT: Record<Conversation["status"], string> = {
  pending: "bg-emerald-400",
  open: "bg-destructive",
  snoozed: "bg-amber-400",
  resolved: "bg-muted-foreground/60",
};

const PRIORITY_TONE: Record<Conversation["priority"], string | null> = {
  urgent: "bg-destructive/15 text-destructive ring-destructive/30",
  high: "bg-amber-500/15 text-amber-200 ring-amber-500/30",
  medium: "bg-sky-500/15 text-sky-200 ring-sky-500/30",
  low: "bg-white/[0.06] text-muted-foreground ring-white/10",
  none: null,
};

function WaitPill({ conversation, now }: { conversation: Conversation; now: number }) {
  if (!conversation.waitingSince) return null;
  const wait = formatWait(conversation.waitingSince, now);
  if (!wait) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ring-1",
        conversation.overdue
          ? "bg-destructive/15 text-destructive ring-destructive/30"
          : "bg-white/[0.06] text-muted-foreground ring-white/10",
      )}
      title={conversation.overdue ? "Reply overdue" : "Waiting on a reply"}
    >
      <span className={cn("size-1.5 rounded-full", conversation.overdue ? "bg-destructive" : "bg-muted-foreground")} aria-hidden />
      {wait}
    </span>
  );
}

function Row({
  conversation,
  selected,
  now,
  onSelect,
}: {
  conversation: Conversation;
  selected: boolean;
  now: number;
  onSelect: (id: string) => void;
}) {
  const lead = conversation.lead;
  const priorityTone = PRIORITY_TONE[conversation.priority];
  const customLabels = conversation.labels.filter((l) => l !== conversation.originLabel && l !== lead.market);
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(conversation.id)}
        aria-current={selected ? "true" : undefined}
        className={cn(
          "group/row flex w-full gap-3 border-b border-white/[0.06] px-3 py-3 text-left transition-colors",
          selected
            ? "bg-primary/[0.08] ring-1 ring-inset ring-primary/25"
            : "hover:bg-white/[0.04]",
        )}
      >
        <span className="relative mt-0.5 shrink-0">
          <span
            className={cn(
              "flex size-9 items-center justify-center rounded-full text-[11px] font-semibold uppercase ring-1",
              conversation.unread
                ? "bg-primary/20 text-primary ring-primary/30"
                : "bg-white/[0.06] text-foreground/80 ring-white/10",
            )}
            aria-hidden
          >
            {leadInitialsFromName(lead.name)}
          </span>
          <span
            className={cn(
              "absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-background",
              STATUS_DOT[conversation.status],
            )}
            title={STATUS_COPY[conversation.status].label}
            aria-hidden
          />
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
            <span className="truncate">{conversation.webinarTitle ?? conversation.originLabel}</span>
            {conversation.assigneeName ? (
              <span className="inline-flex max-w-[45%] items-center gap-1 truncate">
                <span className="size-3.5 shrink-0 rounded-full bg-white/10 text-center text-[8px] leading-[14px] font-semibold uppercase">
                  {leadInitialsFromName(conversation.assigneeName).slice(0, 1)}
                </span>
                <span className="truncate">{conversation.assigneeName}</span>
              </span>
            ) : (
              <span className="shrink-0 italic opacity-70">Unassigned</span>
            )}
          </span>

          <span className="mt-0.5 flex items-center justify-between gap-2">
            <span
              className={cn(
                "truncate text-[13px]",
                conversation.unread ? "font-semibold text-foreground" : "font-medium text-foreground/90",
              )}
            >
              {lead.name}
            </span>
            <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
              {formatRelativeTime(conversation.lastActivityAt, now)}
            </span>
          </span>

          <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
            {conversation.lastDirection === "out" ? (
              <CornerUpLeft className="size-3 shrink-0 opacity-70" aria-label="Last message from us" />
            ) : null}
            <span className={cn("line-clamp-1 min-w-0 flex-1", conversation.unread && "text-foreground/85")}>
              {conversation.preview}
            </span>
            {conversation.unread ? (
              <span className="size-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />
            ) : null}
          </span>

          {conversation.waitingSince || priorityTone || customLabels.length ? (
            <span className="mt-1.5 flex flex-wrap items-center gap-1">
              <WaitPill conversation={conversation} now={now} />
              {priorityTone ? (
                <span className={cn("rounded-md px-1.5 py-0.5 text-[10px] font-medium capitalize ring-1", priorityTone)}>
                  {conversation.priority}
                </span>
              ) : null}
              {customLabels.slice(0, 2).map((label) => (
                <span
                  key={label}
                  className="rounded-md bg-white/[0.05] px-1.5 py-0.5 text-[10px] text-muted-foreground ring-1 ring-white/10"
                >
                  {label}
                </span>
              ))}
            </span>
          ) : null}
        </span>
      </button>
    </li>
  );
}

/** Rows rendered at a time. More load as the list is scrolled. */
export const LIST_PAGE_SIZE = 50;

export function ConversationList({
  conversations,
  poolSize,
  poolTruncated,
  poolTotal,
  resetKey,
  search,
  onSearch,
  advanced,
  onAdvanced,
  counts,
  tab,
  onTab,
  status,
  onStatus,
  sort,
  onSort,
  selectedId,
  onSelect,
  loading,
  refreshing,
  onRefresh,
  now,
  onOpenSidebar,
  className,
}: {
  conversations: Conversation[];
  /** Conversations loaded before filters, for "x of y". */
  poolSize: number;
  poolTruncated: boolean;
  poolTotal: number;
  /** Changes whenever the filters change, so the window snaps back to the top. */
  resetKey: string;
  search: string;
  onSearch: (value: string) => void;
  advanced: AdvancedFilters;
  onAdvanced: (next: AdvancedFilters) => void;
  counts: Record<ListTab, number>;
  tab: ListTab;
  onTab: (tab: ListTab) => void;
  status: StatusFilter;
  onStatus: (status: StatusFilter) => void;
  sort: SortId;
  onSort: (sort: SortId) => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
  loading: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  now: number;
  onOpenSidebar?: () => void;
  className?: string;
}) {
  const tabs: { id: ListTab; label: string }[] = [
    { id: "mine", label: "Mine" },
    { id: "unassigned", label: "Unassigned" },
    { id: "all", label: "All" },
  ];
  const statusLabel = STATUS_FILTERS.find((s) => s.id === status)?.label ?? "All statuses";

  // Render a window of rows and grow it on scroll; thousands of rows at once
  // make every poll and keystroke slow.
  const [visible, setVisible] = useState(LIST_PAGE_SIZE);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLLIElement | null>(null);
  useEffect(() => {
    setVisible(LIST_PAGE_SIZE);
    scrollRef.current?.scrollTo({ top: 0 });
  }, [resetKey]);
  const shown = conversations.slice(0, visible);
  const remaining = conversations.length - shown.length;
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || remaining <= 0 || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible((v) => v + LIST_PAGE_SIZE);
        }
      },
      { root: scrollRef.current, rootMargin: "200px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [remaining, shown.length]);

  return (
    <section
      className={cn(
        "flex h-full w-[20rem] shrink-0 flex-col border-r border-white/8 bg-background/25",
        className,
      )}
      aria-label="Conversation list"
    >
      <header className="flex items-center gap-1.5 border-b border-white/8 px-3 py-2">
        {onOpenSidebar ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="rounded-lg"
            aria-label="Show folders"
            onClick={onOpenSidebar}
          >
            <PanelLeftOpen className="size-4" />
          </Button>
        ) : null}
        <h2 className="min-w-0 flex-1 truncate font-serif text-base font-medium tracking-tight">
          Conversations
        </h2>
        {status !== "all" ? (
          <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary ring-1 ring-primary/25">
            {statusLabel}
          </span>
        ) : null}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon-sm" className="rounded-lg" aria-label="Filter by status">
              <Filter className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuLabel>Status</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={status} onValueChange={(v) => onStatus(v as StatusFilter)}>
              {STATUS_FILTERS.map((s) => (
                <DropdownMenuRadioItem key={s.id} value={s.id}>
                  {s.label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon-sm" className="rounded-lg" aria-label="Sort">
              <ArrowUpDown className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuLabel>Sort by</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={sort} onValueChange={(v) => onSort(v as SortId)}>
              {SORTS.map((s) => (
                <DropdownMenuRadioItem key={s.id} value={s.id}>
                  {s.label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="rounded-lg"
          aria-label="Refresh"
          onClick={onRefresh}
          disabled={refreshing}
        >
          {refreshing ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
        </Button>
      </header>

      <InboxSearchBar
        search={search}
        onSearch={onSearch}
        advanced={advanced}
        onAdvanced={onAdvanced}
      />

      <div className="flex items-center gap-1 border-b border-white/8 px-2" role="tablist" aria-label="Assignment">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => onTab(t.id)}
            className={cn(
              "-mb-px flex items-center gap-1.5 border-b-2 px-2.5 py-2 text-xs font-medium transition-colors",
              tab === t.id
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
            <span
              className={cn(
                "rounded-md px-1.5 py-px text-[10px] tabular-nums ring-1",
                tab === t.id ? "bg-primary/15 ring-primary/25" : "bg-white/[0.05] ring-white/10",
              )}
            >
              {counts[t.id]}
            </span>
          </button>
        ))}
      </div>

      <div ref={scrollRef} className="jm-scroll min-h-0 flex-1 overflow-y-auto">
        {loading ? (
          <ul className="animate-pulse">
            {Array.from({ length: 7 }).map((_, i) => (
              <li key={i} className="flex gap-3 border-b border-white/[0.06] px-3 py-3">
                <span className="size-9 rounded-full bg-white/[0.06]" />
                <span className="flex-1 space-y-2">
                  <span className="block h-2.5 w-1/3 rounded bg-white/[0.06]" />
                  <span className="block h-3 w-2/3 rounded bg-white/[0.08]" />
                  <span className="block h-2.5 w-full rounded bg-white/[0.05]" />
                </span>
              </li>
            ))}
          </ul>
        ) : conversations.length === 0 ? (
          <div className="flex h-full min-h-[200px] flex-col items-center justify-center gap-1 px-6 text-center">
            <Check className="size-5 text-primary" aria-hidden />
            <p className="text-sm text-muted-foreground">No conversations match this view.</p>
          </div>
        ) : (
          <ul>
            {shown.map((conversation) => (
              <Row
                key={conversation.id}
                conversation={conversation}
                selected={conversation.id === selectedId}
                now={now}
                onSelect={onSelect}
              />
            ))}
            {remaining > 0 ? (
              <li ref={sentinelRef} className="px-3 py-3 text-center">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 rounded-lg text-xs text-muted-foreground"
                  onClick={() => setVisible((v) => v + LIST_PAGE_SIZE)}
                >
                  Show {Math.min(remaining, LIST_PAGE_SIZE)} more ({remaining} left)
                </Button>
              </li>
            ) : null}
          </ul>
        )}
      </div>

      {!loading ? (
        <footer className="flex items-center justify-between gap-2 border-t border-white/8 px-3 py-1.5 text-[11px] text-muted-foreground">
          <span className="tabular-nums">
            {conversations.length === poolSize
              ? `${poolSize.toLocaleString()} conversation${poolSize === 1 ? "" : "s"}`
              : `${conversations.length.toLocaleString()} of ${poolSize.toLocaleString()}`}
          </span>
          {poolTruncated ? (
            <span
              className="text-amber-300"
              title="The pool is larger than the inbox loads. Narrow it with search or filters."
            >
              Loaded {poolSize.toLocaleString()} of {poolTotal.toLocaleString()}
            </span>
          ) : null}
        </footer>
      ) : null}
    </section>
  );
}
