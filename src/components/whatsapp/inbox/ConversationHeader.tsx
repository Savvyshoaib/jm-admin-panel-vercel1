import { Link } from "wouter";
import {
  AlarmClock,
  Bot,
  CheckCheck,
  ChevronDown,
  ExternalLink,
  HandHelping,
  Loader2,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  Undo2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Conversation } from "@/lib/inboxModel";
import { formatUkDateTime, formatWait } from "@/lib/whatsappOps";
import { cn } from "@/lib/utils";
import { leadInitialsFromName } from "@/services/whatsappApi";

export type SnoozePreset = "1h" | "tomorrow" | "week";

function snoozeUntil(preset: SnoozePreset): string {
  const d = new Date();
  if (preset === "1h") d.setHours(d.getHours() + 1);
  if (preset === "tomorrow") {
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
  }
  if (preset === "week") d.setDate(d.getDate() + 7);
  return d.toISOString();
}

export function ConversationHeader({
  conversation,
  busy,
  canHandBack,
  contactPanelOpen,
  onToggleContactPanel,
  onTakeOver,
  onHandBack,
  onSnooze,
  onResolve,
  onReopen,
  now,
}: {
  conversation: Conversation;
  busy: boolean;
  canHandBack: boolean;
  contactPanelOpen: boolean;
  onToggleContactPanel: () => void;
  onTakeOver: () => void;
  onHandBack: () => void;
  onSnooze: (until: string) => void;
  onResolve: () => void;
  onReopen: () => void;
  now: number;
}) {
  const lead = conversation.lead;
  const status = conversation.status;
  const wait = conversation.waitingSince ? formatWait(conversation.waitingSince, now) : null;
  const blocked = conversation.mode === "blocked";

  const primary = (() => {
    if (blocked) return null;
    if (status === "pending") {
      return (
        <Button type="button" size="sm" className="rounded-lg" disabled={busy} onClick={onTakeOver}>
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <HandHelping className="size-3.5" />}
          Take over
        </Button>
      );
    }
    if (status === "open") {
      const button = (
        <Button
          type="button"
          size="sm"
          className="rounded-lg"
          disabled={busy || !canHandBack}
          onClick={onHandBack}
        >
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Bot className="size-3.5" />}
          Hand back to Joe
        </Button>
      );
      if (canHandBack) return button;
      return (
        <Tooltip>
          <TooltipTrigger asChild>
            <span>{button}</span>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            Joe cannot resume this chat yet. It needs an authorised owner or a corrected booking link.
          </TooltipContent>
        </Tooltip>
      );
    }
    return (
      <Button type="button" size="sm" variant="outline" className="rounded-lg" disabled={busy} onClick={onReopen}>
        <RotateCcw className="size-3.5" />
        Reopen
      </Button>
    );
  })();

  return (
    <header className="flex shrink-0 items-center gap-3 border-b border-white/8 px-4 py-2.5">
      <span
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-[11px] font-semibold uppercase ring-1 ring-white/10"
        aria-hidden
      >
        {leadInitialsFromName(lead.name)}
      </span>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[15px] font-semibold tracking-tight">{lead.name}</h1>
        <p className="flex min-w-0 items-center gap-1.5 truncate text-[11px] text-muted-foreground">
          <span className="truncate">{conversation.webinarTitle ?? conversation.originLabel}</span>
          {conversation.snoozedUntil && status === "snoozed" ? (
            <>
              <span aria-hidden>·</span>
              <span>Snoozed until {formatUkDateTime(conversation.snoozedUntil)}</span>
            </>
          ) : null}
        </p>
      </div>

      {wait ? (
        <span
          className={cn(
            "hidden items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold tabular-nums ring-1 md:inline-flex",
            conversation.overdue
              ? "bg-destructive/15 text-destructive ring-destructive/30"
              : "bg-white/[0.06] text-muted-foreground ring-white/10",
          )}
          title={conversation.overdue ? "Reply overdue" : "Lead waiting"}
        >
          <AlarmClock className="size-3.5" aria-hidden />
          {wait}
        </span>
      ) : null}

      <div className="flex items-center gap-1">
        {primary}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              className="rounded-lg"
              aria-label="More conversation actions"
              disabled={busy}
            >
              <ChevronDown className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>Status</DropdownMenuLabel>
            {status !== "pending" && !blocked ? (
              <DropdownMenuItem disabled={!canHandBack} onSelect={onHandBack}>
                <Bot className="size-4" /> Hand back to Joe
              </DropdownMenuItem>
            ) : null}
            {status !== "open" && !blocked ? (
              <DropdownMenuItem onSelect={onTakeOver}>
                <HandHelping className="size-4" /> Take over
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Snooze</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => onSnooze(snoozeUntil("1h"))}>
              <AlarmClock className="size-4" /> For 1 hour
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onSnooze(snoozeUntil("tomorrow"))}>
              <AlarmClock className="size-4" /> Until tomorrow 9:00
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onSnooze(snoozeUntil("week"))}>
              <AlarmClock className="size-4" /> For a week
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {status === "resolved" ? (
              <DropdownMenuItem onSelect={onReopen}>
                <Undo2 className="size-4" /> Reopen
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onSelect={onResolve}>
                <CheckCheck className="size-4" /> Resolve
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href={`/whatsapp/leads/${encodeURIComponent(lead.id)}`}>
                <ExternalLink className="size-4" /> Open full profile
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="rounded-lg"
          aria-label={contactPanelOpen ? "Hide contact panel" : "Show contact panel"}
          aria-pressed={contactPanelOpen}
          onClick={onToggleContactPanel}
        >
          {contactPanelOpen ? <PanelRightClose className="size-4" /> : <PanelRightOpen className="size-4" />}
        </Button>
      </div>
    </header>
  );
}
