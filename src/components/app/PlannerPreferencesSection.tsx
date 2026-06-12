import { usePlannerPreferences, type PlannerPreferences } from "@/hooks/usePlannerPreferences";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background";

const PEAK_OPTIONS: { value: PlannerPreferences["energy_peak"]; label: string }[] = [
  { value: "morning", label: "Morning" },
  { value: "afternoon", label: "Afternoon" },
  { value: "evening", label: "Evening" },
];

export function PlannerPreferencesSection() {
  const { prefs, save, loaded } = usePlannerPreferences();

  if (!loaded) return null;

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-foreground/70 uppercase tracking-wider flex items-center gap-2">
        <Sparkles className="h-3.5 w-3.5 text-primary" />
        Daily Planner
      </h2>

      <div className="rounded-xl border border-border bg-card p-4 space-y-4">
        {/* Work hours */}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Work starts">
            <input
              type="time"
              value={prefs.work_start}
              onChange={(e) => save({ work_start: e.target.value })}
              className={cn(
                "w-full bg-muted/40 rounded-md px-3 py-2 text-sm border border-transparent focus:border-primary/50",
                focusRing
              )}
            />
          </Field>
          <Field label="Work ends">
            <input
              type="time"
              value={prefs.work_end}
              onChange={(e) => save({ work_end: e.target.value })}
              className={cn(
                "w-full bg-muted/40 rounded-md px-3 py-2 text-sm border border-transparent focus:border-primary/50",
                focusRing
              )}
            />
          </Field>
        </div>

        {/* Lunch */}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Lunch start">
            <input
              type="time"
              value={prefs.lunch_start}
              onChange={(e) => save({ lunch_start: e.target.value })}
              className={cn(
                "w-full bg-muted/40 rounded-md px-3 py-2 text-sm border border-transparent focus:border-primary/50",
                focusRing
              )}
            />
          </Field>
          <Field label="Lunch duration (min)">
            <input
              type="number"
              min={0}
              max={240}
              step={15}
              value={prefs.lunch_duration_minutes}
              onChange={(e) => save({ lunch_duration_minutes: Number(e.target.value) })}
              className={cn(
                "w-full bg-muted/40 rounded-md px-3 py-2 text-sm border border-transparent focus:border-primary/50",
                focusRing
              )}
            />
          </Field>
        </div>

        <Field label="Default focus duration (min)">
          <input
            type="number"
            min={5}
            max={240}
            step={5}
            value={prefs.default_focus_minutes}
            onChange={(e) => save({ default_focus_minutes: Number(e.target.value) })}
            className={cn(
              "w-full bg-muted/40 rounded-md px-3 py-2 text-sm border border-transparent focus:border-primary/50",
              focusRing
            )}
          />
        </Field>

        <Field label="Energy peak">
          <div className="flex items-center gap-1 bg-muted rounded-lg p-0.5">
            {PEAK_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => save({ energy_peak: opt.value })}
                className={cn(
                  "flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors",
                  focusRing,
                  prefs.energy_peak === opt.value
                    ? "bg-background shadow-sm text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </Field>

        <p className="text-[11px] text-muted-foreground leading-snug pt-1">
          Used by <span className="font-medium text-foreground">Plan my day</span> to suggest the best slots based on your rhythm.
        </p>
      </div>
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-[11px] uppercase tracking-wide text-muted-foreground font-medium mb-1.5">
        {label}
      </span>
      {children}
    </label>
  );
}
