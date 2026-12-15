import { cn } from "@/lib/utils";
import { useWhatsAppChannelStatus } from "@/services/whatsappChannelStatus";

export function InteraktPill({
  connected,
  label,
  className,
}: {
  /** Optional override. When omitted, live channel status is used (cached). */
  connected?: boolean;
  /** Override default Interakt copy. */
  label?: string;
  className?: string;
}) {
  const { status, loading, failed } = useWhatsAppChannelStatus();
  const liveConnected = status?.connected ?? false;
  const isConnected = connected ?? liveConnected;
  const pending = connected === undefined && loading && !status && !failed;

  const text =
    label ??
    (pending
      ? "Interakt…"
      : isConnected
        ? `${status?.provider ?? "Interakt"} connected`
        : `${status?.provider ?? "Interakt"} offline`);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1",
        pending
          ? "bg-muted text-muted-foreground ring-border"
          : isConnected
            ? "bg-emerald-500/10 text-emerald-700 ring-emerald-500/25 dark:text-emerald-400"
            : "bg-muted text-muted-foreground ring-border",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "relative flex size-1.5 shrink-0 items-center justify-center",
          !pending && !isConnected && "rounded-full bg-muted-foreground",
        )}
      >
        {pending ? (
          <span className="size-1.5 animate-pulse rounded-full bg-muted-foreground" />
        ) : null}
        {isConnected ? (
          <>
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400/70 opacity-75" />
            <span className="animate-interakt-blink relative size-1.5 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.7)]" />
          </>
        ) : null}
      </span>
      {text}
    </span>
  );
}
