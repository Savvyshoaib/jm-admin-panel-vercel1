import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** Marks UI that still uses design-only / demo series (no matching API field). */
export function DemoDataBadge({ className }: { className?: string }) {
  return (
    <Badge
      variant="secondary"
      className={cn(
        "h-5 px-1.5 text-[10px] font-normal tracking-wide text-muted-foreground",
        className,
      )}
    >
      Demo data
    </Badge>
  );
}
