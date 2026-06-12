import { useEffect } from "react";

type Handler = (e: KeyboardEvent) => void;

export function useHotkey(combo: string, handler: Handler, deps: unknown[] = []) {
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const tag = target?.tagName;
      const inField = tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable;
      const wantsMeta = combo.includes("mod+");
      const key = combo.replace("mod+", "").toLowerCase();

      if (wantsMeta) {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === key) {
          e.preventDefault();
          handler(e);
        }
        return;
      }
      if (inField) return;
      if (e.key.toLowerCase() === key && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        handler(e);
      }
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
