import { HelpCircle, Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SEARCH_HINTS, parseSearch } from "@/lib/leadSearch";
import {
  ATTENTION_REASONS,
  NO_ADVANCED_FILTERS,
  advancedFilterCount,
  type AdvancedFilters,
} from "@/lib/inboxModel";
import { cn } from "@/lib/utils";

const MARKETS = ["UK", "UAE", "UK + UAE", "Undecided"];
const INTERESTS = ["High", "Medium", "Low", "Unknown"];
const BOOKINGS: { id: string; label: string }[] = [
  { id: "none", label: "No booking" },
  { id: "link_sent", label: "Link sent" },
  { id: "awaiting", label: "Awaiting" },
  { id: "verified", label: "Verified" },
  { id: "invalid_link", label: "Invalid link" },
  { id: "cancelled", label: "Cancelled" },
];
const MODES: { id: string; label: string }[] = [
  { id: "active", label: "Joe replying" },
  { id: "human", label: "Person in control" },
  { id: "paused", label: "Paused" },
  { id: "blocked", label: "Do not message" },
];
const ATTENTION_OPTIONS = [{ id: "any", label: "Needs attention" }, ...ATTENTION_REASONS];
const PRIORITIES = ["urgent", "high", "medium", "low", "none"];

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { id: string; label: string }[];
}) {
  return (
    <label className="block space-y-1">
      <span className="text-[11px] font-medium text-muted-foreground">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="glass-input h-8 w-full rounded-lg border border-input px-2 text-xs outline-none focus-visible:border-ring"
      >
        <option value="all">Any</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

const MARKET_OPTIONS = MARKETS.map((v) => ({ id: v, label: v }));
const INTEREST_OPTIONS = INTERESTS.map((v) => ({ id: v, label: v }));
const opt = (values: string[]) =>
  values.map((v) => ({ id: v, label: v.charAt(0).toUpperCase() + v.slice(1) }));

/** "?" popover listing the search operators. Shared with the leads page. */
export function SearchTips({
  search,
  onSearch,
}: {
  search: string;
  onSearch: (value: string) => void;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="rounded-lg"
          aria-label="Search tips"
        >
          <HelpCircle className="size-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-2 p-3">
        <p className="text-xs font-medium">Search tips</p>
        <p className="text-[11px] text-muted-foreground">
          Words are combined, so every word must match. Searches names, phone numbers
          in any format, email, source, status, notes, locations, labels and the latest
          summary. Message text is searched inside an open conversation.
        </p>
        <ul className="space-y-1">
          {SEARCH_HINTS.map((hint) => (
            <li key={hint.example} className="flex items-baseline justify-between gap-3 text-[11px]">
              <button
                type="button"
                className="shrink-0 rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] hover:bg-white/10"
                onClick={() => onSearch(`${search.trim()} ${hint.example}`.trim())}
              >
                {hint.example}
              </button>
              <span className="text-right text-muted-foreground">{hint.meaning}</span>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

export function InboxSearchBar({
  search,
  onSearch,
  advanced,
  onAdvanced,
  className,
}: {
  search: string;
  onSearch: (value: string) => void;
  advanced: AdvancedFilters;
  onAdvanced: (next: AdvancedFilters) => void;
  className?: string;
}) {
  const active = advancedFilterCount(advanced);
  const parsed = parseSearch(search);
  const set = (patch: Partial<AdvancedFilters>) => onAdvanced({ ...advanced, ...patch });

  return (
    <div className={cn("space-y-1.5 border-b border-white/8 px-3 py-2", className)}>
      <div className="flex items-center gap-1.5">
        <label className="relative block min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Search (try owner:alex)"
            aria-label="Search conversations"
            className="glass-input h-8 w-full rounded-lg border border-input pr-2 pl-8 text-[13px] outline-none placeholder:text-muted-foreground/70 focus-visible:border-ring"
          />
        </label>

        <SearchTips search={search} onSearch={onSearch} />

        <Popover>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="relative rounded-lg"
              aria-label={active ? `Filters (${active} active)` : "Filters"}
            >
              <SlidersHorizontal className="size-4" />
              {active ? (
                <span className="absolute -top-0.5 -right-0.5 flex size-3.5 items-center justify-center rounded-full bg-primary text-[9px] font-semibold text-primary-foreground">
                  {active}
                </span>
              ) : null}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-72 space-y-3 p-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium">Filters</p>
              <button
                type="button"
                className="text-[11px] text-muted-foreground hover:text-foreground disabled:opacity-40"
                disabled={active === 0}
                onClick={() => onAdvanced(NO_ADVANCED_FILTERS)}
              >
                Clear all
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Select label="Market" value={advanced.market} onChange={(v) => set({ market: v })} options={MARKET_OPTIONS} />
              <Select label="Interest" value={advanced.interest} onChange={(v) => set({ interest: v })} options={INTEREST_OPTIONS} />
              <Select label="Booking" value={advanced.booking} onChange={(v) => set({ booking: v })} options={BOOKINGS} />
              <Select label="Who is replying" value={advanced.mode} onChange={(v) => set({ mode: v })} options={MODES} />
              <Select label="Attention" value={advanced.attention} onChange={(v) => set({ attention: v })} options={ATTENTION_OPTIONS} />
              <Select label="Priority" value={advanced.priority} onChange={(v) => set({ priority: v })} options={opt(PRIORITIES)} />
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={advanced.unreadOnly}
                onChange={(e) => set({ unreadOnly: e.target.checked })}
              />
              Unread only
            </label>
          </PopoverContent>
        </Popover>
      </div>

      {active > 0 || parsed.ops.length + parsed.flags.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1" aria-label="Active filters">
          {advanced.attention !== "all" ? <Chip label={ATTENTION_OPTIONS.find((o) => o.id === advanced.attention)?.label ?? advanced.attention} onClear={() => set({ attention: "all" })} /> : null}
          {advanced.market !== "all" ? <Chip label={`Market: ${advanced.market}`} onClear={() => set({ market: "all" })} /> : null}
          {advanced.interest !== "all" ? <Chip label={`Interest: ${advanced.interest}`} onClear={() => set({ interest: "all" })} /> : null}
          {advanced.booking !== "all" ? <Chip label={`Booking: ${BOOKINGS.find((b) => b.id === advanced.booking)?.label ?? advanced.booking}`} onClear={() => set({ booking: "all" })} /> : null}
          {advanced.mode !== "all" ? <Chip label={MODES.find((m) => m.id === advanced.mode)?.label ?? advanced.mode} onClear={() => set({ mode: "all" })} /> : null}
          {advanced.priority !== "all" ? <Chip label={`Priority: ${advanced.priority}`} onClear={() => set({ priority: "all" })} /> : null}
          {advanced.unreadOnly ? <Chip label="Unread" onClear={() => set({ unreadOnly: false })} /> : null}
          {parsed.ops.map((op, i) => (
            <Chip key={`op-${i}`} label={`${op.negate ? "not " : ""}${op.field}: ${op.value}`} tone="search" />
          ))}
          {parsed.flags.map((f, i) => (
            <Chip key={`fl-${i}`} label={`${f.negate ? "not " : ""}${f.flag}`} tone="search" />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Chip({
  label,
  onClear,
  tone,
}: {
  label: string;
  onClear?: () => void;
  tone?: "search";
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] ring-1",
        tone === "search"
          ? "bg-white/[0.05] text-muted-foreground ring-white/10"
          : "bg-primary/10 text-primary ring-primary/25",
      )}
    >
      {label}
      {onClear ? (
        <button type="button" aria-label={`Remove ${label}`} onClick={onClear} className="hover:text-foreground">
          <X className="size-3" />
        </button>
      ) : null}
    </span>
  );
}
