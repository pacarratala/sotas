import { useState } from "react";
import { Settings2, ArrowDown, ArrowUp } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  useViewPrefs,
  type SortKey,
} from "@/hooks/useViewPrefs";

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "manual", label: "Custom order" },
  { value: "created", label: "Date created" },
  { value: "due", label: "Due date" },
  { value: "priority", label: "Priority" },
  { value: "title", label: "Title" },
];

export function ViewPopover({
  showGroupBy = false,
  showGroupByProject = false,
  showCompact = false,
}: {
  showGroupBy?: boolean;
  showGroupByProject?: boolean;
  /** Only show the "Compact view" toggle when the surface uses it (Board view). */
  showCompact?: boolean;
}) {
  const { prefs, setPrefs, reset } = useViewPrefs();
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          data-tour="view"
          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md text-[13px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          title="View settings"
          aria-label="View settings"
        >
          <Settings2 className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">View</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={6} className="w-[280px] p-0">
        <div className="flex items-center justify-between px-3 py-2 border-b border-border">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            View
          </span>
        </div>

        <div className="px-3 py-3 space-y-4">
          {/* Display */}
          <Section title="Display">
            {showCompact && (
              <ToggleRow
                label="Compact view"
                checked={prefs.compact}
                onChange={(v) => setPrefs({ compact: v })}
              />
            )}
            <ToggleRow
              label="Show completed tasks"
              checked={prefs.showCompleted}
              onChange={(v) => setPrefs({ showCompleted: v })}
            />
            <ToggleRow
              label="Show archived"
              checked={prefs.showArchived}
              onChange={(v) => setPrefs({ showArchived: v })}
            />
          </Section>


          {/* Sort by */}
          <Section title="Sort by">
            <div className="flex items-center gap-1.5">
              <Select
                value={prefs.sort}
                onValueChange={(v) => setPrefs({ sort: v as SortKey })}
              >
                <SelectTrigger className="h-7 text-xs flex-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SORT_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value} className="text-xs">
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <button
                type="button"
                onClick={() =>
                  setPrefs({ sortDir: prefs.sortDir === "asc" ? "desc" : "asc" })
                }
                className="h-7 w-7 rounded-md border border-border flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted"
                title={prefs.sortDir === "asc" ? "Ascending" : "Descending"}
              >
                {prefs.sortDir === "asc" ? (
                  <ArrowUp className="h-3.5 w-3.5" />
                ) : (
                  <ArrowDown className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </Section>

          {showGroupByProject && (
            <Section title="Grouping">
              <ToggleRow
                label="Group by project"
                checked={prefs.groupByProject}
                onChange={(v) => setPrefs({ groupByProject: v })}
              />
            </Section>
          )}

        </div>

        <div className="border-t border-border px-3 py-2 flex items-center justify-end">
          <button
            type="button"
            onClick={reset}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            Reset to default
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold mb-1.5">
        {title}
      </div>
      {children}
    </div>
  );
}

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between py-1 cursor-pointer">
      <span className="text-sm">{label}</span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

