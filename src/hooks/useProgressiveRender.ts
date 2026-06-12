import { useState, useCallback, useRef, useEffect } from "react";

const INITIAL_BATCH = 20;
const LOAD_MORE = 20;

/**
 * Returns a subset of `items` that grows as the user scrolls.
 * Attach `sentinelRef` to a div at the bottom of the list.
 */
export function useProgressiveRender<T>(items: T[], batchSize = INITIAL_BATCH) {
  const [limit, setLimit] = useState(batchSize);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // Reset limit when items change significantly (e.g. filter change)
  const prevLen = useRef(items.length);
  useEffect(() => {
    if (Math.abs(items.length - prevLen.current) > 5) {
      setLimit(batchSize);
    }
    prevLen.current = items.length;
  }, [items.length, batchSize]);

  // IntersectionObserver to load more when sentinel enters viewport
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setLimit((prev) => Math.min(prev + LOAD_MORE, items.length));
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [items.length]);

  const visible = items.slice(0, limit);
  const hasMore = limit < items.length;

  return { visible, hasMore, sentinelRef };
}
