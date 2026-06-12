import { useCallback, useEffect, useRef } from "react";

/**
 * Axis-locked horizontal swipe to navigate between an ordered list of tabs.
 *
 * Behavior:
 * - On touchstart, captures the start point.
 * - On the first touchmove, locks the gesture to either "x" or "y":
 *     - If |dx| > |dy| AND |dx| > THRESHOLD_LOCK → axis = "x" (we own the gesture).
 *     - Else axis = "y" → we never touch this gesture again; browser scrolls natively.
 * - On touchend, if axis === "x" and |dx| > THRESHOLD_FIRE, change tab.
 *   Swipe LEFT → next tab. Swipe RIGHT → previous tab. No wrap-around.
 *
 * Containers using this hook MUST keep `touch-action: pan-y` so vertical
 * scrolling stays native and only horizontal is interpreted by JS.
 *
 * Excludes horizontal-scroll regions: any ancestor of the touch target marked
 * with `[data-no-swipe-tabs]` or having a horizontally scrollable overflow.
 */
export function useSwipeTabs<T extends string>({
  tabs,
  current,
  onChange,
  enabled = true,
}: {
  tabs: readonly T[];
  current: T;
  onChange: (next: T) => void;
  enabled?: boolean;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const state = useRef<{
    startX: number;
    startY: number;
    axis: "x" | "y" | null;
    active: boolean;
  }>({ startX: 0, startY: 0, axis: null, active: false });

  const indexOf = useCallback((t: T) => tabs.indexOf(t), [tabs]);

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled || tabs.length < 2) return;

    const THRESHOLD_LOCK = 10; // px to decide dominant axis
    const THRESHOLD_FIRE = 50; // px to actually change tab

    const isInsideExcluded = (target: EventTarget | null) => {
      let node = target as HTMLElement | null;
      while (node && node !== el) {
        if (node.dataset?.noSwipeTabs != null) return true;
        // Horizontally scrollable region (chips, kanban board, etc.)
        const style = node instanceof HTMLElement ? window.getComputedStyle(node) : null;
        if (style && (style.overflowX === "auto" || style.overflowX === "scroll")) {
          if (node.scrollWidth > node.clientWidth + 1) return true;
        }
        node = node.parentElement;
      }
      return false;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        state.current.active = false;
        return;
      }
      if (isInsideExcluded(e.target)) {
        state.current.active = false;
        return;
      }
      const t = e.touches[0];
      state.current = { startX: t.clientX, startY: t.clientY, axis: null, active: true };
    };

    const onTouchMove = (e: TouchEvent) => {
      const s = state.current;
      if (!s.active) return;
      const t = e.touches[0];
      const dx = t.clientX - s.startX;
      const dy = t.clientY - s.startY;
      if (s.axis === null) {
        if (Math.abs(dx) < THRESHOLD_LOCK && Math.abs(dy) < THRESHOLD_LOCK) return;
        s.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
        if (s.axis === "y") {
          // give up the gesture — browser will handle vertical scroll
          s.active = false;
        }
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      const s = state.current;
      if (!s.active || s.axis !== "x") {
        s.active = false;
        return;
      }
      const t = e.changedTouches[0];
      const dx = t.clientX - s.startX;
      s.active = false;
      if (Math.abs(dx) < THRESHOLD_FIRE) return;
      const i = indexOf(current);
      if (i < 0) return;
      if (dx < 0 && i < tabs.length - 1) onChange(tabs[i + 1]);
      else if (dx > 0 && i > 0) onChange(tabs[i - 1]);
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: true });
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    el.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [enabled, tabs, current, onChange, indexOf]);

  return ref;
}
