import * as React from "react";
import { format, isValid, parse, setHours, setMinutes } from "date-fns";
import { Calendar as CalendarIcon, Clock } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

/** Local datetime used by existing WhatsApp forms (`datetime-local` compatible). */
const VALUE_FORMAT = "yyyy-MM-dd'T'HH:mm";
const DISPLAY_FORMAT = "dd MMM yyyy · hh:mm a";

const HOURS_12 = Array.from({ length: 12 }, (_, i) => i + 1);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);

function parseValue(value: string | null | undefined): Date | undefined {
  const raw = String(value ?? "").trim();
  if (!raw) return undefined;
  // Support both datetime-local and ISO strings
  const normalized = raw.includes("T")
    ? raw.slice(0, 16)
    : raw.slice(0, 10) + "T00:00";
  const parsed = parse(normalized, VALUE_FORMAT, new Date());
  return isValid(parsed) ? parsed : undefined;
}

function toValue(date: Date): string {
  return format(date, VALUE_FORMAT);
}

function getHour12(date: Date): number {
  const h = date.getHours() % 12;
  return h === 0 ? 12 : h;
}

function getPeriod(date: Date): "AM" | "PM" {
  return date.getHours() >= 12 ? "PM" : "AM";
}

function applyTime(
  base: Date,
  hour12: number,
  minute: number,
  period: "AM" | "PM",
): Date {
  let hour24 = hour12 % 12;
  if (period === "PM") hour24 += 12;
  return setMinutes(setHours(base, hour24), minute);
}

function TimeColumn({
  label,
  values,
  selected,
  onSelect,
  formatValue,
}: {
  label: string;
  values: Array<number | string>;
  selected: number | string;
  onSelect: (value: number | string) => void;
  formatValue?: (value: number | string) => string;
}) {
  return (
    <div className="flex min-w-[3.25rem] flex-col">
      <p className="px-1 pb-1 text-center text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <ScrollArea className="h-52 rounded-xl ring-1 ring-white/10">
        <div className="flex flex-col gap-0.5 p-1">
          {values.map((value) => {
            const active = value === selected;
            return (
              <button
                key={String(value)}
                type="button"
                onClick={() => onSelect(value)}
                className={cn(
                  "h-8 rounded-lg px-2 text-sm tabular-nums transition-colors",
                  active
                    ? "bg-primary text-primary-foreground"
                    : "text-foreground hover:bg-white/8",
                )}
              >
                {formatValue ? formatValue(value) : String(value)}
              </button>
            );
          })}
        </div>
      </ScrollArea>
    </div>
  );
}

type DateTimePickerProps = {
  value?: string | null;
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  id?: string;
  allowClear?: boolean;
};

function DateTimePicker({
  value,
  onChange,
  disabled = false,
  placeholder = "Pick date & time",
  className,
  id,
  allowClear = false,
}: DateTimePickerProps) {
  const [open, setOpen] = React.useState(false);
  const selected = parseValue(value);
  const [month, setMonth] = React.useState<Date>(() => selected ?? new Date());
  const [draft, setDraft] = React.useState<Date>(() => selected ?? new Date());

  React.useEffect(() => {
    if (selected) {
      setMonth(selected);
      setDraft(selected);
    }
  }, [value]);

  React.useEffect(() => {
    if (open) {
      const next = selected ?? new Date();
      setMonth(next);
      setDraft(next);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sync only on open
  }, [open]);

  const hour12 = getHour12(draft);
  const minute = draft.getMinutes();
  const period = getPeriod(draft);

  const commit = (next: Date, close = false) => {
    setDraft(next);
    onChange(toValue(next));
    if (close) setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          disabled={disabled}
          data-empty={!selected}
          className={cn(
            "glass-input h-11 w-full justify-start gap-2.5 rounded-xl px-3.5 py-2.5 text-left font-normal md:h-10 md:text-sm",
            "border-input hover:bg-white/6",
            "data-[empty=true]:text-muted-foreground/70",
            "focus-visible:border-ring focus-visible:ring-0",
            className,
          )}
        >
          <CalendarIcon className="size-4 shrink-0 text-primary/80" />
          <span className="truncate">
            {selected ? format(selected, DISPLAY_FORMAT) : placeholder}
          </span>
          <Clock className="ml-auto size-3.5 shrink-0 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="glass-strong w-auto max-w-[calc(100vw-2rem)] rounded-2xl p-0"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <div className="flex flex-col sm:flex-row">
          <div className="p-2 sm:border-r sm:border-white/10">
            <Calendar
              key={open ? "open" : "closed"}
              mode="single"
              selected={draft}
              month={month}
              onMonthChange={setMonth}
              onSelect={(date) => {
                if (!date) return;
                const next = applyTime(
                  date,
                  getHour12(draft),
                  draft.getMinutes(),
                  getPeriod(draft),
                );
                setMonth(date);
                commit(next);
              }}
            />
          </div>
          <div className="space-y-3 p-3">
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Clock className="size-3.5 text-primary" />
              Time
            </p>
            <div className="flex gap-2">
              <TimeColumn
                label="Hour"
                values={HOURS_12}
                selected={hour12}
                formatValue={(v) => String(v).padStart(2, "0")}
                onSelect={(v) =>
                  commit(applyTime(draft, Number(v), minute, period))
                }
              />
              <TimeColumn
                label="Min"
                values={MINUTES}
                selected={minute}
                formatValue={(v) => String(v).padStart(2, "0")}
                onSelect={(v) =>
                  commit(applyTime(draft, hour12, Number(v), period))
                }
              />
              <TimeColumn
                label="Period"
                values={["AM", "PM"]}
                selected={period}
                onSelect={(v) =>
                  commit(applyTime(draft, hour12, minute, v as "AM" | "PM"))
                }
              />
            </div>
            <div className="flex gap-2">
              {allowClear ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 flex-1 rounded-xl text-muted-foreground"
                  onClick={() => {
                    onChange("");
                    setOpen(false);
                  }}
                >
                  Clear
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                className="h-8 flex-1 rounded-xl"
                onClick={() => commit(draft, true)}
              >
                Done
              </Button>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export { DateTimePicker };
