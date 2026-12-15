import { cn } from "@/lib/utils";
import {
  leadOriginLabel,
  type LeadOrigin,
} from "@/lib/whatsappCampaigns";

const tone: Record<LeadOrigin, string> = {
  webinar: "bg-primary/10 text-primary ring-primary/25",
  outbound: "bg-amber-500/10 text-amber-900 ring-amber-500/30 dark:text-amber-200",
  organic_inbound:
    "bg-emerald-500/10 text-emerald-800 ring-emerald-500/25 dark:text-emerald-300",
};

export function OriginBadge({
  origin,
  className,
}: {
  origin: LeadOrigin;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-lg px-2 py-0.5 text-[11px] font-medium ring-1",
        tone[origin],
        className,
      )}
    >
      {leadOriginLabel(origin)}
    </span>
  );
}
