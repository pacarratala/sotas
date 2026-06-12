import { useRef, memo } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { cn } from "@/lib/utils";

/**
 * Generic virtualised list wrapper.
 * Renders only the visible items + overscan, drastically reducing DOM nodes
 * for long task lists on mobile.
 *
 * Usage:
 *   <VirtualList items={tasks} estimateSize={56} renderItem={(task) => <TaskCard ... />} />
 */
interface VirtualListProps<T> {
  items: T[];
  /** Estimated row height in px (default 56) */
  estimateSize?: number;
  /** Number of items to render outside the viewport (default 5) */
  overscan?: number;
  /** CSS class for the scroll container */
  className?: string;
  /** Key extractor — defaults to index */
  getItemKey?: (item: T, index: number) => string | number;
  /** Render a single item */
  renderItem: (item: T, index: number) => React.ReactNode;
}

function VirtualListImpl<T>({
  items,
  estimateSize = 56,
  overscan = 5,
  className,
  getItemKey,
  renderItem,
}: VirtualListProps<T>) {
  const parentRef = useRef<HTMLDivElement>(null);

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => estimateSize,
    overscan,
    getItemKey: getItemKey
      ? (index) => getItemKey(items[index], index)
      : undefined,
  });

  const virtualItems = virtualizer.getVirtualItems();

  return (
    <div ref={parentRef} className={cn("overflow-y-auto", className)}>
      <div
        className="relative w-full"
        style={{ height: `${virtualizer.getTotalSize()}px` }}
      >
        {virtualItems.map((virtualRow) => (
          <div
            key={virtualRow.key}
            data-index={virtualRow.index}
            ref={virtualizer.measureElement}
            className="absolute left-0 right-0"
            style={{ transform: `translateY(${virtualRow.start}px)` }}
          >
            {renderItem(items[virtualRow.index], virtualRow.index)}
          </div>
        ))}
      </div>
    </div>
  );
}

export const VirtualList = memo(VirtualListImpl) as typeof VirtualListImpl;
