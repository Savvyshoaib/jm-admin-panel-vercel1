import { Construction } from "lucide-react";
import { cn } from "@/lib/utils";

/** Soft placeholder when a capability is not available yet. Never shows route paths. */
export function ApiPendingPanel({
  title = "Coming soon",
  description = "This section is not available yet.",
  className,
}: {
  title?: string;
  description?: string;
  /** @deprecated Kept for call-site compatibility; never rendered in UI. */
  endpoints?: string[];
  className?: string;
}) {
  return (
    <section
      className={cn(
        "glass-panel flex flex-col items-start gap-3 rounded-2xl p-5 ring-1 ring-amber-500/25",
        className,
      )}
      role="status"
    >
      <div className="flex items-center gap-2 text-amber-700 dark:text-amber-200">
        <Construction className="size-4 shrink-0" aria-hidden />
        <p className="text-sm font-medium">{title}</p>
      </div>
      <p className="text-sm text-muted-foreground">{description}</p>
    </section>
  );
}
