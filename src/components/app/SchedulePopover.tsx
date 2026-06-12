import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { addDays, addWeeks, format, nextMonday, startOfWeek } from "date-fns";
import { CalendarDays, Sunrise, Sofa, Coffee, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ReactNode, ReactElement } from "react";

export function SchedulePopover({
  children,
  onPick,
  align = "start",
}: {
  children: ReactNode;
  onPick: (date: Date | null) => void;
  align?: "start" | "center" | "end";
}) {
  const today = new Date();
  const presets = [
    { label: "Today", icon: Sunrise, date: today, hint: format(today, "EEE") },
    { label: "Tomorrow", icon: Coffee, date: addDays(today, 1), hint: format(addDays(today, 1), "EEE") },
    { label: "Next week", icon: ArrowRight, date: nextMonday(today), hint: format(nextMonday(today), "EEE d") },
    { label: "Next weekend", icon: Sofa, date: addDays(startOfWeek(addWeeks(today, 1), { weekStartsOn: 1 }), 5), hint: "Sat" },
    { label: "Someday", icon: CalendarDays, date: null, hint: "" },
  ];

  return (
    <Popover>
      <PopoverTrigger asChild>
        <span className="inline-flex">{children}</span>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align={align}>
        <div className="flex">
          <div className="w-44 p-2 border-r border-border space-y-0.5">
            {presets.map((p) => (
              <button
                key={p.label}
                onClick={() => onPick(p.date)}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm text-foreground hover:bg-muted text-left"
              >
                <p.icon className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="flex-1">{p.label}</span>
                <span className="text-xs text-muted-foreground">{p.hint}</span>
              </button>
            ))}
          </div>
          <Calendar
            mode="single"
            onSelect={(d) => d && onPick(d)}
            initialFocus
            className={cn("p-3 pointer-events-auto")}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}
