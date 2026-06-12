import { useEffect, useRef } from "react";

/**
 * Swaps the document title for a playful version when the tab is hidden,
 * and restores the original when the user returns.
 *
 * The favicon is intentionally left untouched — the brand logo must always
 * stay visible in the tab; only the title text changes.
 */
const AWAY_MESSAGES = [
  "Sotas · come back",
  "Sotas · we miss you",
  "Sotas · your to-dos await",
  "Sotas · still here",
];

const BACK_TITLE = "Sotas — Plan your day with AI. Get your week back.";
const DEFAULT_TITLE = "Sotas — Plan your day with AI. Get your week back.";

export function usePlayfulTitle() {
  const idxRef = useRef(0);
  const backTimerRef = useRef<number | null>(null);
  const originalTitleRef = useRef<string>(typeof document !== "undefined" ? document.title : DEFAULT_TITLE);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        const i = idxRef.current % AWAY_MESSAGES.length;
        idxRef.current += 1;
        document.title = AWAY_MESSAGES[i];
      } else {
        const original = originalTitleRef.current || BACK_TITLE;
        document.title = BACK_TITLE;
        if (backTimerRef.current) window.clearTimeout(backTimerRef.current);
        backTimerRef.current = window.setTimeout(() => {
          document.title = original;
        }, 2200);
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      if (backTimerRef.current) window.clearTimeout(backTimerRef.current);
    };
  }, []);
}
