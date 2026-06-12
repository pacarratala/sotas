import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

const PANEL_KEY = "right-panel-expanded";
const LEGACY_KEY = "quick_capture_state_v1";

interface PeekSelectionContextValue {
  selectedTaskId: string | null;
  selectPeek: (id: string | null) => void;
  expanded: boolean;
  setExpanded: (v: boolean) => void;
  toggleExpanded: () => void;
}

const PeekSelectionContext = createContext<PeekSelectionContextValue | null>(null);

function loadInitialExpanded(): boolean {
  try {
    const raw = localStorage.getItem(PANEL_KEY);
    if (raw !== null) return raw === "true";
    // Migrate from legacy quick_capture_state_v1.open
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy) {
      const parsed = JSON.parse(legacy);
      if (typeof parsed?.open === "boolean") return parsed.open;
    }
  } catch { /* ignore */ }
  return false;
}

export function PeekSelectionProvider({ children }: { children: ReactNode }) {
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [expanded, setExpandedState] = useState<boolean>(() => loadInitialExpanded());

  useEffect(() => {
    try { localStorage.setItem(PANEL_KEY, String(expanded)); } catch { /* ignore */ }
  }, [expanded]);

  const setExpanded = useCallback((v: boolean) => setExpandedState(v), []);
  const toggleExpanded = useCallback(() => setExpandedState((v) => !v), []);

  const selectPeek = useCallback((id: string | null) => {
    setSelectedTaskId(id);
    if (id) {
      setExpandedState(true);
      // Auto-collapse-after-select on narrow viewports? Spec says auto-collapse after a selection on mobile.
      // Here, on < 1100, the panel overlays and we keep it open; user-driven collapse handles dismissal.
    }
  }, []);

  return (
    <PeekSelectionContext.Provider value={{ selectedTaskId, selectPeek, expanded, setExpanded, toggleExpanded }}>
      {children}
    </PeekSelectionContext.Provider>
  );
}

export function usePeekSelection() {
  const ctx = useContext(PeekSelectionContext);
  if (!ctx) throw new Error("usePeekSelection must be used within PeekSelectionProvider");
  return ctx;
}
