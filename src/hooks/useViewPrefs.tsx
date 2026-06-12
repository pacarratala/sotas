import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type SortKey = "manual" | "created" | "due" | "priority" | "title";
export type SortDir = "asc" | "desc";
export type GroupBy = "none" | "status" | "priority" | "project" | "due";
export type Density = "comfortable" | "compact";

export interface ViewPrefs {
  compact: boolean;
  showCompleted: boolean;
  showArchived: boolean;
  sort: SortKey;
  sortDir: SortDir;
  groupBy: GroupBy;
  density: Density;
  groupByProject: boolean;
}

export const DEFAULT_VIEW_PREFS: ViewPrefs = {
  compact: false,
  showCompleted: true,
  showArchived: false,
  sort: "manual",
  sortDir: "asc",
  groupBy: "none",
  density: "comfortable",
  groupByProject: false,
};



const KEY = "view_prefs";

function readStorage(): ViewPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_VIEW_PREFS;
    return { ...DEFAULT_VIEW_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_VIEW_PREFS;
  }
}

interface ViewPrefsCtx {
  prefs: ViewPrefs;
  setPrefs: (patch: Partial<ViewPrefs>) => void;
  reset: () => void;
}

const Ctx = createContext<ViewPrefsCtx>({
  prefs: DEFAULT_VIEW_PREFS,
  setPrefs: () => {},
  reset: () => {},
});

export function ViewPrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setState] = useState<ViewPrefs>(() => readStorage());

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(prefs));
    } catch {
      /* ignore */
    }
  }, [prefs]);

  const setPrefs = (patch: Partial<ViewPrefs>) =>
    setState((s) => ({ ...s, ...patch }));
  const reset = () => setState(DEFAULT_VIEW_PREFS);

  return <Ctx.Provider value={{ prefs, setPrefs, reset }}>{children}</Ctx.Provider>;
}

export function useViewPrefs() {
  return useContext(Ctx);
}
