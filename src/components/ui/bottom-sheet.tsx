import * as React from "react";
import { Drawer as Vaul } from "vaul";
import { cn } from "@/lib/utils";

/**
 * BottomSheet — single source of truth for mobile bottom-sheet overlays.
 *
 * Mobile: slides up from bottom to ~75% of viewport (uses 100dvh-aware sizing),
 * shows a drag handle, dismissible by dragging down or tapping the backdrop,
 * respects safe-area-inset-bottom for the home indicator.
 *
 * Desktop: caller decides — by default it still renders as a small bottom
 * sheet (consistent with Vaul). If the caller wants a popover/centered panel
 * on desktop, render that separately and use BottomSheet only on mobile.
 *
 * Designed to be reused by later stages (Move-to picker, Schedule picker,
 * Filters, sort menus, etc.).
 */

export interface BottomSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: React.ReactNode;
  /** Custom header (replaces drag-handle + title row when provided). */
  header?: React.ReactNode;
  /** Optional sticky footer (e.g. action buttons). */
  footer?: React.ReactNode;
  /** Viewport-height fraction the sheet snaps to (default 0.75). */
  heightFraction?: number;
  className?: string;
  contentClassName?: string;
  children: React.ReactNode;
  ariaLabel?: string;
}

export function BottomSheet({
  open,
  onOpenChange,
  title,
  header,
  footer,
  heightFraction = 0.75,
  className,
  contentClassName,
  children,
  ariaLabel,
}: BottomSheetProps) {
  // Subtract the keyboard inset so the sheet shrinks to stay fully visible
  // while a virtual keyboard is open.
  const heightStyle = {
    height: `calc(${Math.round(heightFraction * 100)}dvh - var(--keyboard-inset, 0px))`,
    maxHeight: `calc(100dvh - var(--keyboard-inset, 0px))`,
  } as React.CSSProperties;

  return (
    <Vaul.Root open={open} onOpenChange={onOpenChange} shouldScaleBackground>
      <Vaul.Portal>
        <Vaul.Overlay className="fixed inset-0 z-50 bg-black/50 dark:bg-black/70" />
        <Vaul.Content
          aria-label={ariaLabel}
          className={cn(
            "fixed inset-x-0 bottom-0 z-50 flex flex-col rounded-t-2xl border-t border-border bg-card text-card-foreground shadow-2xl outline-none",
            className,
          )}
          style={heightStyle}
        >
          {/* Header */}
          {header ?? (
            <div className="shrink-0">
              <div className="mx-auto mt-2 h-1.5 w-12 rounded-full bg-muted" aria-hidden="true" />
              {title && (
                <div className="px-4 pt-2 pb-3 border-b border-border">
                  <Vaul.Title className="text-base font-semibold leading-tight">
                    {title}
                  </Vaul.Title>
                </div>
              )}
            </div>
          )}

          {/* Body */}
          <div
            className={cn(
              "flex-1 min-h-0 overflow-y-auto overscroll-contain",
              contentClassName,
            )}
          >
            {children}
          </div>

          {/* Footer */}
          {footer && (
            <div
              className="shrink-0 border-t border-border bg-card px-4 py-3"
              style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 0.75rem)" }}
            >
              {footer}
            </div>
          )}
        </Vaul.Content>
      </Vaul.Portal>
    </Vaul.Root>
  );
}
