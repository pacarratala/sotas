import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

/**
 * Three independent dimensions:
 * - `workspace` — legacy Personal/Work/All toggle PLUS user-created custom
 *   workspaces (identified by a `ws_` prefixed id). Used to filter tasks /
 *   projects / notes across the app.
 * - `activeKey` ("personal" | <team uuid>) — workspace switcher in the sidebar.
 *   Drives team_id assignment for new resources.
 * - `customWorkspaces` — user-defined workspaces persisted in localStorage.
 */
export type Workspace = "personal" | "work" | "all" | string;

export type CustomWorkspace = {
  id: string;          // "ws_<uuid>"
  name: string;
  description?: string;
  icon: string;        // emoji
  color: string;       // hex
  createdAt: string;
};

const ACTIVE_KEY = "active_workspace_id";
const LEGACY_KEY = "workspace_filter";
const CUSTOM_KEY = "sotas_custom_workspaces";
const PINNED_KEY = "sotas_pinned_workspaces";
const DEFAULT_PINNED: string[] = ["work", "personal"];

export function isCustomWorkspace(w: string): boolean {
  return typeof w === "string" && w.startsWith("ws_");
}


interface WorkspaceCtx {
  workspace: Workspace;
  activeTeamId: string | null;
  activeKey: string;
  setActive: (key: string) => void;
  setWorkspace: (w: Workspace) => void;
  customWorkspaces: CustomWorkspace[];
  createWorkspace: (input: { name: string; description?: string; icon: string; color: string }) => CustomWorkspace;
  deleteWorkspace: (id: string) => void;
  pinnedWorkspaces: string[];
  isPinned: (id: string) => boolean;
  pinWorkspace: (id: string) => void;
  unpinWorkspace: (id: string) => void;
}

const Ctx = createContext<WorkspaceCtx>({
  workspace: "work",
  activeTeamId: null,
  activeKey: "personal",
  setActive: () => {},
  setWorkspace: () => {},
  customWorkspaces: [],
  createWorkspace: () => ({ id: "", name: "", icon: "", color: "", createdAt: "" }),
  deleteWorkspace: () => {},
  pinnedWorkspaces: DEFAULT_PINNED,
  isPinned: () => false,
  pinWorkspace: () => {},
  unpinWorkspace: () => {},
});


function readActive(): string {
  if (typeof window === "undefined") return "personal";
  try { return window.localStorage.getItem(ACTIVE_KEY) || "personal"; } catch { return "personal"; }
}
function readLegacy(): Workspace {
  if (typeof window === "undefined") return "work";
  try {
    const v = window.localStorage.getItem(LEGACY_KEY);
    if (v === "personal" || v === "work" || v === "all" || (v && v.startsWith("ws_"))) return v;
    const def = window.localStorage.getItem("sotas_default_workspace");
    if (def) {
      try {
        const parsed = JSON.parse(def);
        if (parsed === "personal" || parsed === "work" || parsed === "all") return parsed;
      } catch { /* noop */ }
    }
    return "work";
  } catch { return "work"; }
}
function readCustom(): CustomWorkspace[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) return arr.filter((w) => w && typeof w.id === "string" && w.id.startsWith("ws_"));
    return [];
  } catch { return []; }
}
function readPinned(): string[] {
  if (typeof window === "undefined") return DEFAULT_PINNED;
  try {
    const raw = window.localStorage.getItem(PINNED_KEY);
    if (!raw) return DEFAULT_PINNED;
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) {
      const filtered = arr.filter((x) => typeof x === "string" && x !== "all");
      return filtered.length > 0 ? filtered : DEFAULT_PINNED;
    }
    return DEFAULT_PINNED;
  } catch { return DEFAULT_PINNED; }
}


export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [activeKey, setActiveKey] = useState<string>(readActive);
  const [workspace, setWorkspaceState] = useState<Workspace>(readLegacy);
  const [customWorkspaces, setCustomWorkspaces] = useState<CustomWorkspace[]>(readCustom);
  const [pinnedWorkspaces, setPinnedWorkspaces] = useState<string[]>(readPinned);

  const setActive = useCallback((key: string) => {
    setActiveKey(key);
    try { window.localStorage.setItem(ACTIVE_KEY, key); } catch { /* noop */ }
  }, []);

  const setWorkspace = useCallback((w: Workspace) => {
    setWorkspaceState(w);
    try { window.localStorage.setItem(LEGACY_KEY, w); } catch { /* noop */ }
  }, []);

  const persistCustom = useCallback((next: CustomWorkspace[]) => {
    setCustomWorkspaces(next);
    try { window.localStorage.setItem(CUSTOM_KEY, JSON.stringify(next)); } catch { /* noop */ }
  }, []);

  const persistPinned = useCallback((next: string[]) => {
    setPinnedWorkspaces(next);
    try { window.localStorage.setItem(PINNED_KEY, JSON.stringify(next)); } catch { /* noop */ }
  }, []);

  const createWorkspace = useCallback<WorkspaceCtx["createWorkspace"]>((input) => {
    const id = `ws_${(globalThis.crypto?.randomUUID?.() ?? `${Date.now()}${Math.random().toString(36).slice(2)}`).replace(/-/g, "")}`;
    const ws: CustomWorkspace = {
      id,
      name: input.name.trim().slice(0, 60),
      description: input.description?.trim().slice(0, 200) || undefined,
      icon: input.icon || "🗂️",
      color: input.color || "#5A8CB9",
      createdAt: new Date().toISOString(),
    };
    persistCustom([...customWorkspaces, ws]);
    return ws;
  }, [customWorkspaces, persistCustom]);

  const deleteWorkspace = useCallback((id: string) => {
    persistCustom(customWorkspaces.filter((w) => w.id !== id));
    // Remove from pinned if present
    if (pinnedWorkspaces.includes(id)) {
      persistPinned(pinnedWorkspaces.filter((p) => p !== id));
    }
    // If currently active, fall back to "work"
    if (workspace === id) setWorkspace("work");
  }, [customWorkspaces, persistCustom, workspace, setWorkspace, pinnedWorkspaces, persistPinned]);

  const isPinned = useCallback((id: string) => pinnedWorkspaces.includes(id), [pinnedWorkspaces]);

  const pinWorkspace = useCallback((id: string) => {
    if (id === "all" || pinnedWorkspaces.includes(id)) return;
    persistPinned([...pinnedWorkspaces, id]);
  }, [pinnedWorkspaces, persistPinned]);

  const unpinWorkspace = useCallback((id: string) => {
    // Guard: keep at least 1 pinned workspace
    if (pinnedWorkspaces.length <= 1) return;
    if (!pinnedWorkspaces.includes(id)) return;
    persistPinned(pinnedWorkspaces.filter((p) => p !== id));
  }, [pinnedWorkspaces, persistPinned]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === ACTIVE_KEY && e.newValue) setActiveKey(e.newValue);
      if (e.key === LEGACY_KEY && e.newValue) setWorkspaceState(e.newValue);
      if (e.key === CUSTOM_KEY) setCustomWorkspaces(readCustom());
      if (e.key === PINNED_KEY) setPinnedWorkspaces(readPinned());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const value = useMemo<WorkspaceCtx>(() => ({
    workspace,
    activeTeamId: activeKey === "personal" ? null : activeKey,
    activeKey,
    setActive,
    setWorkspace,
    customWorkspaces,
    createWorkspace,
    deleteWorkspace,
    pinnedWorkspaces,
    isPinned,
    pinWorkspace,
    unpinWorkspace,
  }), [workspace, activeKey, setActive, setWorkspace, customWorkspaces, createWorkspace, deleteWorkspace, pinnedWorkspaces, isPinned, pinWorkspace, unpinWorkspace]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}


export function useWorkspace() {
  return useContext(Ctx);
}
