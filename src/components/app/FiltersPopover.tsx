import { useEffect, useMemo, useState } from "react";
import { SlidersHorizontal, Search, AlertTriangle, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import {
  usePriorityFilter,
  DEFAULT_FILTERS,
  ALL_STATUSES,
  type FiltersState,
  type DueDateOption,
  countActive,
} from "@/hooks/usePriorityFilter";
import { useAuth } from "@/hooks/useAuth";
import { useCategories } from "@/hooks/useCategories";
import { useProjects } from "@/hooks/useProjects";
import { useWorkspace } from "@/hooks/useWorkspace";
import { useTeamMembers } from "@/hooks/useTeams";
import { PRIORITY_CONFIG } from "./priorityConfig";

const STATUS_LABELS: Record<string, string> = {
  todo: "To Do",
  on_hold: "On Hold",
  in_progress: "In Progress",
  review: "Review",
  done: "Done",
};

const DUE_OPTIONS: { value: DueDateOption; label: string }[] = [
  { value: "any", label: "Any" },
  { value: "overdue", label: "Overdue" },
  { value: "today", label: "Today" },
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
  { value: "none", label: "No date" },
  { value: "custom", label: "Custom range" },
];

export function FiltersPopover() {
  const { filters, setFilters, clearFilters, activeCount } = usePriorityFilter();
  const { user } = useAuth();
  const { categories } = useCategories(user?.id ?? null);
  const { projects } = useProjects(user?.id ?? null);
  const { activeTeamId } = useWorkspace();
  const { members } = useTeamMembers(activeTeamId);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<FiltersState>(filters);
  const [projectQuery, setProjectQuery] = useState("");

  // Reset draft each time the popover opens or filters change externally
  useEffect(() => {
    if (open) setDraft(filters);
  }, [open, filters]);

  // Allow opening from anywhere (e.g. mobile top-bar overflow menu).
  useEffect(() => {
    const handler = () => setOpen(true);
    window.addEventListener("sotas:open-filters", handler);
    return () => window.removeEventListener("sotas:open-filters", handler);
  }, []);

  const draftActive = useMemo(() => countActive(draft), [draft]);

  const filteredProjects = useMemo(() => {
    const q = projectQuery.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter((p) => p.name.toLowerCase().includes(q));
  }, [projects, projectQuery]);

  const toggleStatus = (s: string) => {
    setDraft((d) => {
      const next = d.statuses.includes(s)
        ? d.statuses.filter((x) => x !== s)
        : [...d.statuses, s];
      return { ...d, statuses: next };
    });
  };

  const toggleCategory = (id: string) => {
    setDraft((d) => ({
      ...d,
      categoryIds: d.categoryIds.includes(id)
        ? d.categoryIds.filter((x) => x !== id)
        : [...d.categoryIds, id],
    }));
  };

  const toggleProject = (id: string) => {
    setDraft((d) => ({
      ...d,
      projectIds: d.projectIds.includes(id)
        ? d.projectIds.filter((x) => x !== id)
        : [...d.projectIds, id],
    }));
  };

  const apply = () => {
    setFilters(draft);
    setOpen(false);
  };

  const clearAll = () => {
    clearFilters();
    setDraft({ ...DEFAULT_FILTERS });
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          data-tour="filters"
          className={cn(
            "inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md text-[13px] font-medium transition-colors",
            activeCount > 0
              ? "bg-primary/10 text-primary hover:bg-primary/15"
              : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
          title="Filters"
          aria-label="Filters"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Filters</span>
          {activeCount > 0 && (
            <span className="ml-0.5 inline-flex items-center justify-center h-4 min-w-[16px] px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-semibold leading-none">
              {activeCount}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={6}
        className="w-[280px] p-0 max-h-[80vh] overflow-hidden flex flex-col"
      >
        <div className="flex items-center justify-between px-3 py-2 border-b border-border">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Filters
          </span>
          {draftActive > 0 && (
            <span className="text-[10px] text-muted-foreground">{draftActive} active</span>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
          {/* Status */}
          <Section title="Status">
            <div className="space-y-1.5">
              {ALL_STATUSES.map((s) => {
                const checked = draft.statuses.includes(s);
                return (
                  <label
                    key={s}
                    className="flex items-center gap-2 text-sm cursor-pointer hover:text-foreground"
                  >
                    <Checkbox checked={checked} onCheckedChange={() => toggleStatus(s)} />
                    <span>{STATUS_LABELS[s]}</span>
                  </label>
                );
              })}
            </div>
          </Section>

          {/* Priority */}
          <Section title="Priority">
            <div className="space-y-1">
              <RadioRow
                checked={draft.priority === null}
                onSelect={() => setDraft((d) => ({ ...d, priority: null }))}
                label="All"
              />
              {PRIORITY_CONFIG.map((p) => (
                <RadioRow
                  key={p.value}
                  checked={draft.priority === p.value}
                  onSelect={() => setDraft((d) => ({ ...d, priority: p.value }))}
                  label={p.label}
                  dotColor={p.hex}
                />
              ))}
            </div>
          </Section>




          {/* Projects */}
          <Section title="Projects">
            {projects.length > 8 && (
              <div className="relative mb-2">
                <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="Search projects..."
                  value={projectQuery}
                  onChange={(e) => setProjectQuery(e.target.value)}
                  className="h-7 pl-7 text-xs"
                />
              </div>
            )}
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {filteredProjects.length === 0 && (
                <p className="text-xs text-muted-foreground italic">No projects</p>
              )}
              {filteredProjects.map((p) => {
                const checked = draft.projectIds.includes(p.id);
                return (
                  <label
                    key={p.id}
                    className="flex items-center gap-2 text-sm cursor-pointer hover:text-foreground"
                  >
                    <Checkbox checked={checked} onCheckedChange={() => toggleProject(p.id)} />
                    <span className="truncate">{p.name}</span>
                  </label>
                );
              })}
            </div>
          </Section>

          {/* Due date */}
          <Section title="Due date">
            <div className="space-y-1">
              {DUE_OPTIONS.map((o) => (
                <RadioRow
                  key={o.value}
                  checked={draft.dueDate === o.value}
                  onSelect={() => setDraft((d) => ({ ...d, dueDate: o.value }))}
                  label={o.label}
                  icon={o.value === "overdue" ? <AlertTriangle className="h-3 w-3 text-red-500" /> : null}
                />
              ))}
            </div>
            {draft.dueDate === "custom" && (
              <div className="mt-2 rounded-md border border-border p-2">
                <Calendar
                  mode="range"
                  selected={{
                    from: draft.dueDateRange.from ? new Date(draft.dueDateRange.from) : undefined,
                    to: draft.dueDateRange.to ? new Date(draft.dueDateRange.to) : undefined,
                  }}
                  onSelect={(range) =>
                    setDraft((d) => ({
                      ...d,
                      dueDateRange: {
                        from: range?.from ? range.from.toISOString().slice(0, 10) : null,
                        to: range?.to ? range.to.toISOString().slice(0, 10) : null,
                      },
                    }))
                  }
                  className="pointer-events-auto"
                />
              </div>
            )}
          </Section>

          {/* Assignee — Team workspace only */}
          {activeTeamId && (
            <Section title="Assignee">
              {members.length === 0 ? (
                <p className="text-xs text-muted-foreground italic">No teammates yet.</p>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {members.map((m) => {
                    const checked = draft.assignees.includes(m.user_id);
                    const label = m.display_name || "Teammate";
                    return (
                      <label
                        key={m.user_id}
                        className="flex items-center gap-2 text-sm cursor-pointer hover:text-foreground"
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() =>
                            setDraft((d) => ({
                              ...d,
                              assignees: d.assignees.includes(m.user_id)
                                ? d.assignees.filter((x) => x !== m.user_id)
                                : [...d.assignees, m.user_id],
                            }))
                          }
                        />
                        {m.avatar_url ? (
                          <img src={m.avatar_url} alt="" className="h-4 w-4 rounded-full object-cover" />
                        ) : (
                          <span className="h-4 w-4 rounded-full bg-primary/15 text-primary text-[9px] font-semibold flex items-center justify-center">
                            {label.slice(0, 1).toUpperCase()}
                          </span>
                        )}
                        <span className="truncate">
                          {label}
                          {m.user_id === user?.id && <span className="text-muted-foreground"> (you)</span>}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </Section>
          )}
        </div>

        <div className="border-t border-border px-3 py-2 flex items-center justify-between gap-2">
          {draftActive > 0 ? (
            <button
              type="button"
              onClick={clearAll}
              className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
            >
              <X className="h-3 w-3" />
              Clear all
            </button>
          ) : (
            <span />
          )}
          <Button size="sm" onClick={apply} className="h-7 text-xs">
            Apply
          </Button>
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

function RadioRow({
  checked,
  onSelect,
  label,
  dotColor,
  icon,
}: {
  checked: boolean;
  onSelect: () => void;
  label: string;
  dotColor?: string;
  icon?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "w-full flex items-center gap-2 px-1.5 py-1 rounded text-sm text-left transition-colors",
        checked ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted",
      )}
    >
      <span
        className={cn(
          "h-3 w-3 rounded-full border shrink-0",
          checked ? "border-primary bg-primary" : "border-border",
        )}
      />
      {dotColor && (
        <span
          className="h-2.5 w-2.5 rounded-full shrink-0"
          style={{ backgroundColor: dotColor }}
        />
      )}
      {icon}
      <span className="truncate">{label}</span>
    </button>
  );
}
