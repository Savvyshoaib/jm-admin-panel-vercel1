import { AlertCircle, Loader2, MinusCircle, type LucideIcon } from "lucide-react";
import { AnimatedNumber } from "@/components/admin/AnimatedNumber";
import { MiniSpark } from "@/components/whatsapp/WorkerCharts";
import type { MetricCardState } from "@/data/whatsappWorkerMock";
import { cn } from "@/lib/utils";

export function MetricCard({
  label,
  value,
  hint,
  tone = "neutral",
  icon: Icon,
  onClick,
  className,
  spark,
  state = "ready",
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: "up" | "down" | "neutral";
  icon?: LucideIcon;
  onClick?: () => void;
  className?: string;
  spark?: number[];
  state?: MetricCardState;
}) {
  const Comp = onClick && state === "ready" ? "button" : "div";
  const numeric = typeof value === "number" && state === "ready";
  const percent =
    state === "ready" &&
    typeof value === "string" &&
    value.trim().endsWith("%")
      ? Number.parseFloat(value)
      : null;

  return (
    <Comp
      type={onClick && state === "ready" ? "button" : undefined}
      onClick={state === "ready" ? onClick : undefined}
      className={cn(
        "glass-panel dash-card relative flex flex-col gap-1 rounded-2xl px-3.5 py-3 text-left ring-1 ring-white/8 transition-colors",
        onClick &&
          state === "ready" &&
          "hover:border-primary/35 hover:bg-white/6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
        state === "error" && "ring-destructive/30",
        state === "unavailable" && "opacity-80",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="label-eyebrow text-[10px]">{label}</p>
        {state === "loading" ? (
          <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
        ) : state === "error" ? (
          <AlertCircle className="size-3.5 shrink-0 text-destructive" />
        ) : state === "unavailable" || state === "empty" ? (
          <MinusCircle className="size-3.5 shrink-0 text-muted-foreground" />
        ) : Icon ? (
          <Icon className="size-3.5 shrink-0 text-primary/80" aria-hidden />
        ) : null}
      </div>

      {state === "loading" ? (
        <div className="mt-1 h-7 w-16 animate-pulse rounded-md bg-white/10" />
      ) : state === "error" ? (
        <p className="mt-0.5 font-serif text-2xl leading-none text-destructive sm:text-[1.65rem]">
          —
        </p>
      ) : state === "unavailable" ? (
        <p
          className="mt-0.5 font-serif text-2xl leading-none text-muted-foreground sm:text-[1.65rem]"
          aria-label="Metric unavailable — not zero"
        >
          —
        </p>
      ) : state === "empty" ? (
        <p
          className="mt-0.5 font-serif text-2xl tabular-nums leading-none text-muted-foreground sm:text-[1.65rem]"
          aria-label="Zero in range"
        >
          0
        </p>
      ) : numeric ? (
        <p className="mt-0.5 font-serif text-2xl leading-none text-foreground sm:text-[1.65rem]">
          <AnimatedNumber value={value} />
        </p>
      ) : percent != null && Number.isFinite(percent) ? (
        <p className="mt-0.5 font-serif text-2xl tabular-nums leading-none text-foreground sm:text-[1.65rem]">
          <AnimatedNumber value={percent} />
          <span className="text-lg">%</span>
        </p>
      ) : (
        <p className="mt-0.5 animate-fade-in font-serif text-2xl tabular-nums leading-none text-foreground sm:text-[1.65rem]">
          {value}
        </p>
      )}

      <p
        className={cn(
          "truncate text-[10px]",
          state === "error" && "text-destructive",
          state === "unavailable" && "text-muted-foreground",
          state === "empty" && "text-muted-foreground",
          state === "loading" && "text-muted-foreground",
          state === "ready" && tone === "up" && "text-emerald-600 dark:text-emerald-400",
          state === "ready" && tone === "down" && "text-destructive",
          state === "ready" && tone === "neutral" && "text-muted-foreground",
        )}
      >
        {state === "loading"
          ? "Loading…"
          : state === "error"
            ? hint || "Could not load"
            : state === "unavailable"
              ? hint || "Unavailable (not zero)"
              : state === "empty"
                ? hint || "No data in range"
                : `${tone === "up" ? "↑ " : tone === "down" ? "↓ " : ""}${hint ?? ""}`}
      </p>

      {state === "ready" && spark && spark.length > 1 ? (
        <div className="mt-1 opacity-90">
          <MiniSpark values={spark} />
        </div>
      ) : null}
    </Comp>
  );
}
