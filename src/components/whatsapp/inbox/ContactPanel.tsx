import { useState, type ReactNode } from "react";
import { Link } from "wouter";
import {
  CalendarClock,
  Check,
  ChevronDown,
  CircleDashed,
  Copy,
  ExternalLink,
  Flag,
  Mail,
  MapPin,
  Phone,
  Plus,
  StickyNote,
  Tag,
  UserRound,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LeadStatusBadge } from "@/components/whatsapp/LeadStatusBadge";
import type { InternalUser } from "@/models";
import type { Conversation, PrivateNote, Priority } from "@/lib/inboxModel";
import { PRIORITIES } from "@/lib/inboxModel";
import { formatCurrency } from "@/lib/format";
import { formatRelativeTime, formatUkDateTime } from "@/lib/whatsappOps";
import { cn } from "@/lib/utils";
import { leadInitialsFromName } from "@/services/whatsappApi";

const NONE = "__none__";

function copy(label: string, value: string) {
  void navigator.clipboard.writeText(value).then(
    () => toast.success(`${label} copied`),
    () => toast.error(`Could not copy ${label.toLowerCase()}`),
  );
}

function Section({
  title,
  icon: Icon,
  children,
  defaultOpen = true,
  badge,
}: {
  title: string;
  icon: typeof Tag;
  children: ReactNode;
  defaultOpen?: boolean;
  badge?: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border-b border-white/8">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-xs font-semibold text-foreground/90 hover:bg-white/[0.03]"
      >
        <Icon className="size-3.5 text-muted-foreground" aria-hidden />
        <span className="flex-1">{title}</span>
        {badge}
        <ChevronDown
          className={cn("size-3.5 text-muted-foreground transition-transform", open && "rotate-180")}
          aria-hidden
        />
      </button>
      {open ? <div className="px-4 pb-4">{children}</div> : null}
    </section>
  );
}

function FieldRow({ label, value, known }: { label: string; value: ReactNode; known: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5 text-xs">
      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
        {known ? (
          <Check className="size-3 text-emerald-400" aria-label="Captured" />
        ) : (
          <CircleDashed className="size-3 text-amber-300" aria-label="Missing" />
        )}
        {label}
      </span>
      <span className={cn("text-right", known ? "text-foreground" : "text-muted-foreground/70 italic")}>
        {value}
      </span>
    </div>
  );
}

export function ContactPanel({
  conversation,
  agents,
  notes,
  labelOptions,
  onAssign,
  onPriority,
  onToggleLabel,
  onClose,
  now,
  className,
}: {
  conversation: Conversation;
  agents: InternalUser[];
  notes: PrivateNote[];
  labelOptions: string[];
  onAssign: (agent: InternalUser | null) => void;
  onPriority: (priority: Priority) => void;
  onToggleLabel: (label: string) => void;
  onClose?: () => void;
  now: number;
  className?: string;
}) {
  const lead = conversation.lead;
  const assigneeValue =
    agents.find((a) => a.id === conversation.assigneeId)?.id ??
    agents.find((a) => a.name.trim().toLowerCase() === (conversation.assigneeName ?? "").trim().toLowerCase())?.id ??
    (conversation.assigneeName ? `name:${conversation.assigneeName}` : NONE);
  const assignee = agents.find((a) => a.id === assigneeValue);
  const customLabels = conversation.labels.filter(
    (l) => l !== conversation.originLabel && l !== lead.market,
  );
  const mandatory: { label: string; value: ReactNode; known: boolean }[] = [
    {
      label: "Experience",
      value: lead.readiness !== "Unknown" ? lead.readiness : "Not captured",
      known: lead.readiness !== "Unknown",
    },
    {
      label: "Location",
      value: lead.preferredLocations.length ? (
        <span className="inline-flex flex-wrap justify-end gap-1">
          {lead.preferredLocations.map((loc) => (
            <span key={loc} className="inline-flex items-center gap-0.5 rounded bg-white/[0.06] px-1 py-0.5 ring-1 ring-white/10">
              <MapPin className="size-2.5 text-primary" aria-hidden /> {loc}
            </span>
          ))}
        </span>
      ) : lead.market && lead.market !== "Undecided" ? (
        lead.market
      ) : (
        "Not captured"
      ),
      known: lead.preferredLocations.length > 0 || (Boolean(lead.market) && lead.market !== "Undecided"),
    },
    {
      label: "Funding",
      value: lead.funding && lead.funding !== "Unknown" ? lead.funding : "Not captured",
      known: Boolean(lead.funding) && lead.funding !== "Unknown",
    },
    {
      label: "Timeline",
      value: lead.timeline && lead.timeline !== "Unknown" ? lead.timeline : "Not captured",
      known: Boolean(lead.timeline) && lead.timeline !== "Unknown",
    },
  ];
  const extra: { label: string; value: ReactNode; known: boolean }[] = [
    {
      label: "Budget",
      value: lead.budget != null ? formatCurrency(lead.budget, true) : "Not captured",
      known: lead.budget != null,
    },
    { label: "Interest", value: lead.interest, known: lead.interest !== "Unknown" },
  ];
  const captured = mandatory.filter((f) => f.known).length;

  return (
    <aside
      className={cn("flex h-full w-[19rem] shrink-0 flex-col border-l border-white/8 bg-background/40", className)}
      aria-label="Contact panel"
    >
      <div className="flex items-center justify-between border-b border-white/8 px-4 py-2.5">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Contact</p>
        {onClose ? (
          <Button type="button" variant="ghost" size="icon-sm" className="rounded-lg" aria-label="Close contact panel" onClick={onClose}>
            <X className="size-4" />
          </Button>
        ) : null}
      </div>

      <div className="jm-scroll min-h-0 flex-1 overflow-y-auto">
        <div className="border-b border-white/8 px-4 py-4">
          <div className="flex items-start gap-3">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-semibold uppercase text-primary ring-1 ring-primary/25" aria-hidden>
              {leadInitialsFromName(lead.name)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{lead.name}</p>
              <div className="mt-1">
                <LeadStatusBadge status={lead.status} className="text-[10px]" />
              </div>
            </div>
          </div>
          <dl className="mt-3 space-y-1.5 text-xs">
            {lead.phone ? (
              <div className="flex items-center gap-2">
                <Phone className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                <dd className="truncate">{lead.phone}</dd>
              </div>
            ) : null}
            {lead.email ? (
              <div className="flex items-center gap-2">
                <Mail className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                <dd className="truncate">{lead.email}</dd>
              </div>
            ) : null}
            <div className="flex items-center gap-2">
              <Tag className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <dd className="truncate">{conversation.webinarTitle ?? lead.source ?? conversation.originLabel}</dd>
            </div>
            <div className="flex items-center gap-2">
              <MapPin className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <dd className="truncate">{lead.market || "Market unknown"}</dd>
            </div>
          </dl>
          <div className="mt-3 flex items-center gap-1">
            {lead.phone ? (
              <>
                <Button type="button" variant="outline" size="icon-sm" className="rounded-lg" aria-label="Call" asChild>
                  <a href={`tel:${lead.phone}`}><Phone className="size-3.5" /></a>
                </Button>
                <Button type="button" variant="outline" size="icon-sm" className="rounded-lg" aria-label="Copy phone" onClick={() => copy("Phone", lead.phone)}>
                  <Copy className="size-3.5" />
                </Button>
              </>
            ) : null}
            {lead.email ? (
              <Button type="button" variant="outline" size="icon-sm" className="rounded-lg" aria-label="Email" asChild>
                <a href={`mailto:${lead.email}`}><Mail className="size-3.5" /></a>
              </Button>
            ) : null}
            <Button type="button" variant="outline" size="sm" className="ml-auto rounded-lg text-xs" asChild>
              <Link href={`/whatsapp/leads/${encodeURIComponent(lead.id)}`}>
                <ExternalLink className="size-3.5" /> Full profile
              </Link>
            </Button>
          </div>
          {!lead.whatsappConsent || lead.optedOut ? (
            <p className="mt-3 rounded-lg bg-destructive/10 px-2.5 py-1.5 text-[11px] text-destructive ring-1 ring-destructive/25">
              {lead.optedOut ? "Opted out. Do not message." : "No WhatsApp consent on record."}
            </p>
          ) : null}
        </div>

        <Section title="Assignment" icon={UserRound}>
          <div className="space-y-3">
            <div className="space-y-1">
              <p className="text-[11px] text-muted-foreground">Consultant</p>
              <Select
                value={assigneeValue}
                onValueChange={(value) => {
                  if (value === NONE) onAssign(null);
                  else {
                    const agent = agents.find((a) => a.id === value);
                    if (agent) onAssign(agent);
                  }
                }}
              >
                <SelectTrigger className="h-9 w-full rounded-lg text-xs" aria-label="Assigned consultant">
                  <SelectValue placeholder="Unassigned" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Unassigned</SelectItem>
                  {conversation.assigneeName && !assignee ? (
                    <SelectItem value={`name:${conversation.assigneeName}`}>
                      {conversation.assigneeName} (from lead record)
                    </SelectItem>
                  ) : null}
                  {agents.map((agent) => (
                    <SelectItem key={agent.id} value={agent.id}>
                      {agent.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {assignee?.calendlyUrl ? (
                <a
                  href={assignee.calendlyUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                >
                  <CalendarClock className="size-3" aria-hidden /> Booking link for {assignee.name.split(" ")[0]}
                </a>
              ) : null}
            </div>

            <div className="space-y-1">
              <p className="text-[11px] text-muted-foreground">Priority</p>
              <Select value={conversation.priority} onValueChange={(v) => onPriority(v as Priority)}>
                <SelectTrigger className="h-9 w-full rounded-lg text-xs" aria-label="Priority">
                  <Flag className="size-3.5 text-muted-foreground" aria-hidden />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRIORITIES.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] text-muted-foreground">Labels</p>
              <div className="flex flex-wrap items-center gap-1">
                <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary ring-1 ring-primary/25">
                  {conversation.originLabel}
                </span>
                {lead.market && lead.market !== "Undecided" ? (
                  <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[10px] ring-1 ring-white/10">{lead.market}</span>
                ) : null}
                {customLabels.map((label) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => onToggleLabel(label)}
                    className="group inline-flex items-center gap-1 rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[10px] ring-1 ring-white/10 hover:bg-destructive/10 hover:text-destructive hover:ring-destructive/25"
                    title="Remove label"
                  >
                    {label}
                    <X className="size-2.5 opacity-60" aria-hidden />
                  </button>
                ))}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 rounded-md border border-dashed border-white/20 px-1.5 py-0.5 text-[10px] text-muted-foreground hover:border-primary/40 hover:text-primary"
                    >
                      <Plus className="size-2.5" aria-hidden /> Add label
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-48">
                    <DropdownMenuLabel>Labels</DropdownMenuLabel>
                    {labelOptions.map((label) => (
                      <DropdownMenuCheckboxItem
                        key={label}
                        checked={customLabels.includes(label)}
                        onCheckedChange={() => onToggleLabel(label)}
                      >
                        {label}
                      </DropdownMenuCheckboxItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </div>
        </Section>

        <Section
          title="Qualification"
          icon={Check}
          badge={
            <span className={cn("rounded-md px-1.5 py-0.5 text-[10px] tabular-nums ring-1", captured === mandatory.length ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/25" : "bg-amber-500/10 text-amber-200 ring-amber-500/30")}>
              {captured}/{mandatory.length}
            </span>
          }
        >
          <div className="divide-y divide-white/[0.06]">
            {mandatory.map((f) => (
              <FieldRow key={f.label} {...f} />
            ))}
          </div>
          <div className="mt-1 divide-y divide-white/[0.06] border-t border-white/8 pt-1">
            {extra.map((f) => (
              <FieldRow key={f.label} {...f} />
            ))}
          </div>
        </Section>

        <Section title="Booking" icon={CalendarClock} defaultOpen={lead.bookingState !== "none"}>
          <p className="text-xs">
            <span className="font-medium capitalize">{lead.bookingState.replace(/_/g, " ")}</span>
            {lead.bookingEvidence ? <span className="text-muted-foreground"> · {lead.bookingEvidence}</span> : null}
          </p>
          <Button type="button" variant="outline" size="sm" className="mt-2 w-full rounded-lg text-xs" asChild>
            <Link href={`/whatsapp/leads/${encodeURIComponent(lead.id)}`}>Record a booking</Link>
          </Button>
        </Section>

        <Section title="Activity" icon={CalendarClock} defaultOpen={false}>
          <ul className="space-y-1.5 text-xs text-muted-foreground">
            <li>Last contacted: {lead.lastContactedAt ? formatUkDateTime(lead.lastContactedAt) : "never"}</li>
            <li>Last reply: {lead.lastResponseAt ? formatUkDateTime(lead.lastResponseAt) : "never"}</li>
            {conversation.webinarTitle ? <li>Registered: {conversation.webinarTitle}</li> : null}
            {lead.source ? <li>Source: {lead.source}</li> : null}
          </ul>
        </Section>

        <Section title="Private notes" icon={StickyNote} badge={notes.length ? <span className="text-[10px] tabular-nums text-muted-foreground">{notes.length}</span> : null}>
          {notes.length === 0 ? (
            <p className="text-xs text-muted-foreground">No notes yet.</p>
          ) : (
            <ul className="space-y-2">
              {[...notes].reverse().map((note) => (
                <li key={note.id} className="rounded-lg border border-amber-400/20 bg-amber-400/[0.06] px-2.5 py-2 text-xs">
                  <p className="whitespace-pre-wrap">{note.body}</p>
                  <p className="mt-1 text-[10px] text-muted-foreground">
                    {note.author} · {formatRelativeTime(note.at, now)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </aside>
  );
}
