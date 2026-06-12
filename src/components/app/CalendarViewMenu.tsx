import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Switch } from "@/components/ui/switch";
import { SlidersHorizontal, Info } from "lucide-react";
import { cn } from "@/lib/utils";

export type CalendarDensity = "small" | "medium" | "large";

export type CalendarViewSettings = {
  view: number | "W" | "M";
  density: CalendarDensity;
  secondaryTimezone: boolean;
  weekends: boolean;
  declinedEvents: boolean;
  doneTasks: boolean;
};

export const DEFAULT_VIEW_SETTINGS: CalendarViewSettings = {
  view: 3,
  density: "small",
  secondaryTimezone: false,
  weekends: true,
  declinedEvents: true,
  doneTasks: true,
};

type Props = {
  value: CalendarViewSettings;
  onChange: (next: CalendarViewSettings) => void;
};

const VIEW_OPTIONS: Array<number | "W" | "M"> = [1, 2, 3, 4, 5, 6, 7, "W", "M"];

export function CalendarViewMenu({ value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const set = <K extends keyof CalendarViewSettings>(k: K, v: CalendarViewSettings[K]) =>
    onChange({ ...value, [k]: v });

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <TooltipProvider delayDuration={200}>
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <button
                className="h-7 w-7 rounded hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground"
                aria-label="View settings"
              >
                <SlidersHorizontal className="h-4 w-4" />
              </button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent side="bottom">View settings</TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <PopoverContent align="end" className="w-72 p-3 space-y-3">
        <Row label="View">
          <div className="flex flex-wrap gap-1">
            {VIEW_OPTIONS.map((v) => (
              <button
                key={String(v)}
                onClick={() => set("view", v)}
                className={cn(
                  "h-7 min-w-7 px-2 rounded-md text-xs font-medium transition-colors",
                  value.view === v
                    ? "bg-primary/15 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {v}
              </button>
            ))}
          </div>
        </Row>
        <Row label="Density">
          <div className="inline-flex rounded-md bg-muted p-0.5">
            {(["small", "medium", "large"] as CalendarDensity[]).map((d) => (
              <button
                key={d}
                onClick={() => set("density", d)}
                className={cn(
                  "h-6 px-2.5 rounded text-xs font-medium capitalize transition-colors",
                  value.density === d
                    ? "bg-primary/15 text-primary"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {d}
              </button>
            ))}
          </div>
        </Row>
        <div className="h-px bg-border" />
        <Toggle label="Secondary time zone" checked={value.secondaryTimezone} onChange={(v) => set("secondaryTimezone", v)} />
        <Toggle label="Weekends" checked={value.weekends} onChange={(v) => set("weekends", v)} />
        <Toggle label="Declined events" checked={value.declinedEvents} onChange={(v) => set("declinedEvents", v)} />
        <Toggle label="Done tasks" checked={value.doneTasks} onChange={(v) => set("doneTasks", v)} />
        <div className="h-px bg-border" />
        <div className="flex items-start gap-2 text-muted-foreground">
          <Info className="h-3.5 w-3.5 mt-0.5 shrink-0" />
          <p className="text-[11px] leading-relaxed">
            Hour labels within ±20 min of the current time are hidden to prevent overlap with the "Now" indicator.
          </p>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-sm font-medium pt-0.5">{label}</span>
      {children}
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm">{label}</span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
