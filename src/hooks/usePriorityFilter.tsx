import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation, useParams } from "react-router-dom";
import { isPast, parseISO, isToday, startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth, isWithinInterval } from "date-fns";

export type DueDateOption = "any" | "overdue" | "today" | "week" | "month" | "none" | "custom";
export type DateRange = { from: string | null; to: string | null };

export interface FiltersState {
  statuses: string[]; // empty = all
  priority: number | null;
  categoryIds: string[];
  projectIds: string[];
  dueDate: DueDateOption;
  dueDateRange: DateRange;
  assignees: string[];
}

export const ALL_STATUSES = ["todo", "on_hold", "in_progress", "review", "done"];
export const DEFAULT_STATUSES_NO_DONE = ["todo", "on_hold", "in_progress", "review"];

export const DEFAULT_FILTERS: FiltersState = {
  statuses: [...DEFAULT_STATUSES_NO_DONE],
  priority: null,
  categoryIds: [],
  projectIds: [],
  dueDate: "any",
  dueDateRange: { from: null, to: null },
  assignees: [],
};

interface FilterContextValue {
  viewKey: string;
  filters: FiltersState;
  setFilters: (next: FiltersState) => void;
  patchFilters: (patch: Partial<FiltersState>) => void;
  clearFilters: () => void;
  activeCount: number;

  // ── Legacy aliases (back-compat with the rest of the app) ──
  priorityFilter: number | null;
  setPriorityFilter: (v: number | null) => void;
  overdueFilter: boolean;
  setOverdueFilter: (v: boolean) => void;
  categoryFilter: string | null;
  setCategoryFilter: (v: string | null) => void;
}

const PriorityFilterContext = createContext<FilterContextValue | null>(null);

function storageKey(viewKey: string) {
  return `filters_${viewKey}`;
}

function readFilters(viewKey: string): FiltersState {
  try {
    const raw = localStorage.getItem(storageKey(viewKey));
    if (!raw) return { ...DEFAULT_FILTERS };
    return { ...DEFAULT_FILTERS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_FILTERS };
  }
}

/** Map current pathname to a stable view key. */
function deriveViewKey(pathname: string): string {
  if (pathname.startsWith("/inbox")) return "inbox";
  if (pathname.startsWith("/today")) return "today";
  if (pathname.startsWith("/upcoming")) return "upcoming";
  if (pathname.startsWith("/archives")) return "archives";
  if (pathname.startsWith("/project/")) {
    const id = pathname.split("/")[2] ?? "default";
    return `project_${id}`;
  }
  return "global";
}

export function PriorityFilterProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const viewKey = useMemo(() => deriveViewKey(pathname), [pathname]);

  const [filters, setFiltersState] = useState<FiltersState>(() => readFilters(viewKey));

  // Reload state when route changes
  useEffect(() => {
    setFiltersState(readFilters(viewKey));
  }, [viewKey]);

  // Persist on change
  useEffect(() => {
    try {
      localStorage.setItem(storageKey(viewKey), JSON.stringify(filters));
    } catch {
      /* ignore quota */
    }
  }, [filters, viewKey]);

  const setFilters = useCallback((next: FiltersState) => setFiltersState(next), []);
  const patchFilters = useCallback(
    (patch: Partial<FiltersState>) => setFiltersState((s) => ({ ...s, ...patch })),
    [],
  );
  const clearFilters = useCallback(() => setFiltersState({ ...DEFAULT_FILTERS }), []);

  const activeCount = useMemo(() => countActive(filters), [filters]);

  // Legacy adapters
  const priorityFilter = filters.priority;
  const setPriorityFilter = (v: number | null) => patchFilters({ priority: v });
  const overdueFilter = filters.dueDate === "overdue";
  const setOverdueFilter = (v: boolean) =>
    patchFilters({ dueDate: v ? "overdue" : "any" });
  const categoryFilter = filters.categoryIds[0] ?? null;
  const setCategoryFilter = (v: string | null) =>
    patchFilters({ categoryIds: v ? [v] : [] });

  const value: FilterContextValue = {
    viewKey,
    filters,
    setFilters,
    patchFilters,
    clearFilters,
    activeCount,
    priorityFilter,
    setPriorityFilter,
    overdueFilter,
    setOverdueFilter,
    categoryFilter,
    setCategoryFilter,
  };

  return (
    <PriorityFilterContext.Provider value={value}>
      {children}
    </PriorityFilterContext.Provider>
  );
}

export function usePriorityFilter() {
  const ctx = useContext(PriorityFilterContext);
  if (!ctx) {
    // Safe fallback for any context-less usage
    return {
      viewKey: "global",
      filters: { ...DEFAULT_FILTERS },
      setFilters: () => {},
      patchFilters: () => {},
      clearFilters: () => {},
      activeCount: 0,
      priorityFilter: null,
      setPriorityFilter: () => {},
      overdueFilter: false,
      setOverdueFilter: () => {},
      categoryFilter: null,
      setCategoryFilter: () => {},
    } as FilterContextValue;
  }
  return ctx;
}

/** Number of filter facets that diverge from defaults. */
export function countActive(f: FiltersState): number {
  let n = 0;
  if (
    f.statuses.length !== DEFAULT_STATUSES_NO_DONE.length ||
    f.statuses.some((s) => !DEFAULT_STATUSES_NO_DONE.includes(s))
  )
    n++;
  if (f.priority !== null) n++;
  if (f.categoryIds.length > 0) n++;
  if (f.projectIds.length > 0) n++;
  if (f.dueDate !== "any") n++;
  if (f.assignees.length > 0) n++;
  return n;
}

/** Check if a task is overdue (has a past scheduled_date that isn't today). */
export function isTaskOverdue(t: { scheduled_date?: string | null; completed?: boolean }): boolean {
  if (!t.scheduled_date || t.completed) return false;
  const d = parseISO(t.scheduled_date);
  return isPast(d) && !isToday(d);
}

/** Generic predicate that returns true when a task matches the given filters. */
export function matchesFilters(
  t: {
    status?: string | null;
    priority: number;
    category_id?: string | null;
    project_id?: string | null;
    scheduled_date?: string | null;
    completed?: boolean;
    assignee_id?: string | null;
  },
  f: FiltersState,
): boolean {
  // Status (only if user customised it)
  const isCustomStatus =
    f.statuses.length !== DEFAULT_STATUSES_NO_DONE.length ||
    f.statuses.some((s) => !DEFAULT_STATUSES_NO_DONE.includes(s));
  if (isCustomStatus) {
    const status = (t.status ?? "todo").toLowerCase();
    if (!f.statuses.includes(status)) return false;
  }
  if (f.priority !== null && t.priority !== f.priority) return false;
  if (f.categoryIds.length > 0 && (!t.category_id || !f.categoryIds.includes(t.category_id))) return false;
  if (f.projectIds.length > 0 && (!t.project_id || !f.projectIds.includes(t.project_id))) return false;
  if (f.assignees.length > 0 && (!t.assignee_id || !f.assignees.includes(t.assignee_id))) return false;
  if (f.dueDate !== "any") {
    if (f.dueDate === "none") {
      if (t.scheduled_date) return false;
    } else if (!t.scheduled_date) {
      return false;
    } else {
    const d = parseISO(t.scheduled_date);
    const now = new Date();
    if (f.dueDate === "overdue") {
      if (!isTaskOverdue(t)) return false;
    } else if (f.dueDate === "today") {
      if (!isToday(d)) return false;
    } else if (f.dueDate === "week") {
      if (!isWithinInterval(d, { start: startOfWeek(now), end: endOfWeek(now) })) return false;
    } else if (f.dueDate === "month") {
      if (!isWithinInterval(d, { start: startOfMonth(now), end: endOfMonth(now) })) return false;
    } else if (f.dueDate === "custom") {
      const from = f.dueDateRange.from ? startOfDay(parseISO(f.dueDateRange.from)) : null;
      const to = f.dueDateRange.to ? endOfDay(parseISO(f.dueDateRange.to)) : null;
      if (from && d < from) return false;
      if (to && d > to) return false;
    }
    }
  }
  return true;
}
