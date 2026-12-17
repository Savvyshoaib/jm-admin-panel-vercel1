import { cn } from "@/lib/utils";

export function FilterChip({
  active,
  label,
  count,
  onClick,
}: {
  active: boolean;
  label: string;
  count?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium ring-1 transition-colors",
        active
          ? "bg-primary/15 text-primary ring-primary/30"
          : "bg-white/[0.03] text-muted-foreground ring-white/10 hover:bg-white/[0.06] hover:text-foreground",
      )}
    >
      {label}
      {count !== undefined ? (
        <span className="tabular-nums opacity-80">{count.toLocaleString()}</span>
      ) : null}
    </button>
  );
}
