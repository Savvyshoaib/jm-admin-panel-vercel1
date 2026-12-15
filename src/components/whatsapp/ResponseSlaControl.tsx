import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { REPLY_SLA_OPTIONS, useReplySla } from "@/lib/whatsappOps";
import { cn } from "@/lib/utils";

export function ResponseSlaControl({ className }: { className?: string }) {
  const [minutes, setMinutes] = useReplySla();
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <label htmlFor="wa-reply-sla" className="text-xs text-muted-foreground">
        Reply alert
      </label>
      <Select
        value={String(minutes)}
        onValueChange={(value) => setMinutes(Number(value))}
      >
        <SelectTrigger
          id="wa-reply-sla"
          className="h-8 w-[9.5rem] rounded-xl text-xs"
          aria-label="Reply alert threshold"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {REPLY_SLA_OPTIONS.map((option) => (
            <SelectItem key={option.minutes} value={String(option.minutes)}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
