import type { ReactNode } from "react";
import {
  Bot,
  CalendarCheck,
  ChevronDown,
  Clock,
  Folder,
  HandHelping,
  Inbox,
  MessageSquareWarning,
  Search,
  UserCircle2,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  Conversation,
  FolderId,
  ListTab,
} from "@/lib/inboxModel";
import {
  assigneeCounts,
  folderCounts,
  labelCounts,
  tabCounts,
} from "@/lib/inboxModel";
import { cn } from "@/lib/utils";

export type InboxView = {
  tab: ListTab;
  folder: FolderId;
  label: string | null;
  assignee: string | null;
};

const FOLDER_ICONS: Record<Exclude<FolderId, "all" | "unattended">, typeof Folder> = {
  needs_person: HandHelping,
  overdue: Clock,
  joe: Bot,
  follow_up: MessageSquareWarning,
  booked: CalendarCheck,
};

const FOLDER_LABELS: Record<Exclude<FolderId, "all" | "unattended">, string> = {
  needs_person: "Needs a person",
  overdue: "Overdue",
  joe: "With Joe",
  follow_up: "Follow-ups",
  booked: "Booked",
};

function Section({
  title,
  children,
  defaultOpen = true,
}: {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  return (
    <details open={defaultOpen} className="group/section">
      <summary className="flex cursor-pointer select-none items-center gap-2 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
        <span className="flex-1">{title}</span>
        <ChevronDown className="size-3.5 transition-transform group-open/section:rotate-180" aria-hidden />
      </summary>
      <ul className="mb-2 space-y-0.5 px-1.5">{children}</ul>
    </details>
  );
}

function Item({
  active,
  icon: Icon,
  label,
  count,
  onClick,
  swatch,
}: {
  active: boolean;
  icon?: typeof Folder;
  label: string;
  count?: number;
  onClick: () => void;
  swatch?: string;
}) {
  return (
    <li>
      <button
        type="button"
        aria-current={active ? "page" : undefined}
        onClick={onClick}
        className={cn(
          "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] transition-colors",
          active
            ? "bg-primary/12 font-medium text-primary ring-1 ring-primary/25"
            : "text-foreground/85 hover:bg-white/[0.05] hover:text-foreground",
        )}
      >
        {Icon ? <Icon className="size-3.5 shrink-0 opacity-80" aria-hidden /> : null}
        {swatch ? (
          <span className={cn("size-2 shrink-0 rounded-full", swatch)} aria-hidden />
        ) : null}
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {count !== undefined ? (
          <span className="tabular-nums text-[11px] text-muted-foreground">{count}</span>
        ) : null}
      </button>
    </li>
  );
}

const LABEL_SWATCH: Record<string, string> = {
  Webinar: "bg-primary",
  Outbound: "bg-sky-400",
  "Organic inbound": "bg-emerald-400",
  UK: "bg-violet-400",
  UAE: "bg-amber-400",
  "UK + UAE": "bg-pink-400",
};

export function InboxSidebar({
  conversations,
  view,
  onView,
  search,
  onSearch,
  viewerName,
  onClose,
  className,
}: {
  conversations: Conversation[];
  view: InboxView;
  onView: (next: InboxView) => void;
  search: string;
  onSearch: (value: string) => void;
  viewerName: string | null;
  onClose?: () => void;
  className?: string;
}) {
  const tabs = tabCounts(conversations, viewerName);
  const folders = folderCounts(conversations);
  const labels = labelCounts(conversations);
  const people = assigneeCounts(conversations);
  const base: InboxView = { tab: "all", folder: "all", label: null, assignee: null };
  const is = (next: Partial<InboxView>) => {
    const target = { ...base, ...next };
    return (
      view.tab === target.tab &&
      view.folder === target.folder &&
      view.label === target.label &&
      view.assignee === target.assignee
    );
  };

  return (
    <aside
      className={cn(
        "flex h-full w-[15rem] shrink-0 flex-col border-r border-white/8 bg-background/40",
        className,
      )}
      aria-label="Inbox folders"
    >
      <div className="flex items-center gap-1.5 px-3 py-2.5">
        <label className="relative block min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Search conversations"
            aria-label="Search conversations"
            className="glass-input h-8 w-full rounded-lg border border-input pr-2 pl-8 text-[13px] outline-none placeholder:text-muted-foreground/70 focus-visible:border-ring"
          />
        </label>
        {onClose ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="rounded-lg"
            aria-label="Hide folders"
            onClick={onClose}
          >
            <X className="size-4" />
          </Button>
        ) : null}
      </div>

      <nav className="jm-scroll min-h-0 flex-1 overflow-y-auto pb-3">
        <Section title="Conversations">
          <Item
            active={is({})}
            icon={Inbox}
            label="All conversations"
            count={tabs.all}
            onClick={() => onView({ ...base })}
          />
          <Item
            active={is({ tab: "mine" })}
            icon={UserCircle2}
            label="Mine"
            count={tabs.mine}
            onClick={() => onView({ ...base, tab: "mine" })}
          />
          <Item
            active={is({ tab: "unassigned" })}
            icon={Users}
            label="Unassigned"
            count={tabs.unassigned}
            onClick={() => onView({ ...base, tab: "unassigned" })}
          />
          <Item
            active={is({ folder: "unattended" })}
            icon={MessageSquareWarning}
            label="Unattended"
            count={folders.unattended}
            onClick={() => onView({ ...base, folder: "unattended" })}
          />
        </Section>

        <Section title="Folders">
          {(Object.keys(FOLDER_LABELS) as Array<keyof typeof FOLDER_LABELS>).map((id) => (
            <Item
              key={id}
              active={is({ folder: id })}
              icon={FOLDER_ICONS[id]}
              label={FOLDER_LABELS[id]}
              count={folders[id]}
              onClick={() => onView({ ...base, folder: id })}
            />
          ))}
        </Section>

        <Section title="Labels">
          {labels.length === 0 ? (
            <li className="px-2 py-1 text-xs text-muted-foreground">No labels yet</li>
          ) : (
            labels.map(({ label, count }) => (
              <Item
                key={label}
                active={is({ label })}
                swatch={LABEL_SWATCH[label] ?? "bg-muted-foreground"}
                label={label}
                count={count}
                onClick={() => onView({ ...base, label })}
              />
            ))
          )}
        </Section>

        <Section title="Consultants">
          {people.length === 0 ? (
            <li className="px-2 py-1 text-xs text-muted-foreground">Nothing assigned</li>
          ) : (
            people.map(({ name, count }) => (
              <Item
                key={name}
                active={is({ assignee: name })}
                icon={UserCircle2}
                label={name}
                count={count}
                onClick={() => onView({ ...base, assignee: name })}
              />
            ))
          )}
        </Section>
      </nav>
    </aside>
  );
}
