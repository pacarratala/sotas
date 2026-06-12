import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Hook for keyboard navigation of a list of items.
 *
 * Uses a direct ref-map (index → HTMLElement) instead of querySelector
 * for O(1) element lookup on every keystroke.
 *
 * Keys:
 *   ↑ / k  – move focus up
 *   ↓ / j  – move focus down
 *   Enter  – open (single click)
 *   e      – edit (double-click equivalent)
 *   Space  – toggle complete
 *   Home   – first item
 *   End    – last item
 *   Delete / Backspace – delete
 */
export function useKeyboardNav<T extends { id: string }>(
  items: T[],
  callbacks: {
    onOpen?: (item: T) => void;
    onEdit?: (item: T) => void;
    onToggle?: (item: T) => void;
    onDelete?: (item: T) => void;
  }
) {
  const [focusedIndex, setFocusedIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);

  // Direct ref map: index → DOM element. Avoids querySelector on every move.
  const itemRefs = useRef<Map<number, HTMLElement>>(new Map());

  /** Call from the rendered list to register each item's DOM node. */
  const registerRef = useCallback((index: number, el: HTMLElement | null) => {
    if (el) {
      itemRefs.current.set(index, el);
    } else {
      itemRefs.current.delete(index);
    }
  }, []);

  // Keep focused index within bounds when items change
  useEffect(() => {
    if (items.length === 0) {
      setFocusedIndex(-1);
    } else if (focusedIndex >= items.length) {
      setFocusedIndex(items.length - 1);
    }
  }, [items.length, focusedIndex]);

  const scrollIntoView = useCallback((index: number) => {
    requestAnimationFrame(() => {
      const el = itemRefs.current.get(index);
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }, []);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (items.length === 0) return;

      const tag = (e.target as HTMLElement).tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;

      let newIndex = focusedIndex;

      switch (e.key) {
        case "ArrowDown":
        case "j":
          e.preventDefault();
          newIndex = focusedIndex < items.length - 1 ? focusedIndex + 1 : 0;
          break;
        case "ArrowUp":
        case "k":
          e.preventDefault();
          newIndex = focusedIndex > 0 ? focusedIndex - 1 : items.length - 1;
          break;
        case "Home":
          e.preventDefault();
          newIndex = 0;
          break;
        case "End":
          e.preventDefault();
          newIndex = items.length - 1;
          break;
        case "Enter":
          e.preventDefault();
          if (focusedIndex >= 0 && focusedIndex < items.length) {
            callbacks.onOpen?.(items[focusedIndex]);
          }
          return;
        case "e":
          e.preventDefault();
          if (focusedIndex >= 0 && focusedIndex < items.length) {
            callbacks.onEdit?.(items[focusedIndex]);
          }
          return;
        case " ":
          e.preventDefault();
          if (focusedIndex >= 0 && focusedIndex < items.length) {
            callbacks.onToggle?.(items[focusedIndex]);
          }
          return;
        case "Delete":
        case "Backspace":
          if (focusedIndex >= 0 && focusedIndex < items.length) {
            e.preventDefault();
            callbacks.onDelete?.(items[focusedIndex]);
          }
          return;
        default:
          return;
      }

      setFocusedIndex(newIndex);
      scrollIntoView(newIndex);
    },
    [items, focusedIndex, callbacks, scrollIntoView]
  );

  const setFocused = useCallback((index: number) => {
    setFocusedIndex(index);
  }, []);

  return {
    focusedIndex,
    setFocused,
    containerRef,
    handleKeyDown,
    registerRef,
  };
}
