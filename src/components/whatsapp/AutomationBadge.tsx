import { Bot, CirclePause, HandHelping, UserMinus } from "lucide-react";
import type { AutomationMode } from "@/lib/whatsappOps";
import { automationDetail, automationLabel } from "@/lib/whatsappOps";
import { cn } from "@/lib/utils";

const tone: Record<AutomationMode, string> = {
  active:
    "bg-emerald-500/10 text-emerald-800 ring-emerald-500/25 dark:text-emerald-300",
  paused:
    "bg-amber-500/10 text-amber-900 ring-amber-500/30 dark:text-amber-200",
  human: "bg-destructive/10 text-destructive ring-destructive/25",
  blocked: "bg-muted text-muted-foreground ring-border",
};

const icons = {
  active: Bot,
  paused: CirclePause,
  human: HandHelping,
  blocked: UserMinus,
} as const;

export function AutomationBadge({
  mode,
  className,
}: {
  mode: AutomationMode;
  className?: string;
}) {
  const Icon = icons[mode];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-medium ring-1",
        tone[mode],
        className,
      )}
      title={automationDetail(mode)}
    >
      <Icon className="size-3" aria-hidden />
      {automationLabel(mode)}
    </span>
  );
}
