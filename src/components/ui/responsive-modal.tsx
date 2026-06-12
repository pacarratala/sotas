import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * ResponsiveModal — single source of truth for full-screen / centered modals.
 *
 * Behavior:
 * - Mobile (< 640px): full viewport (100dvh), slides up from bottom, header
 *   with title + X close button, scrollable body. Respects safe-area insets
 *   for notches and home indicators.
 * - Desktop (≥ 640px): centered modal capped at max-w-{size} with rounded
 *   corners and shadow.
 *
 * Designed to be reused by all future mobile-overlay migrations
 * (task detail, Move-to, Command Bar, Apply Template, Export, Peek panel…).
 */

type Size = "sm" | "md" | "lg" | "xl";

const SIZE_MAX: Record<Size, string> = {
  sm: "sm:max-w-md",
  md: "sm:max-w-lg",
  lg: "sm:max-w-2xl",
  xl: "sm:max-w-4xl",
};

export interface ResponsiveModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: React.ReactNode;
  description?: React.ReactNode;
  /** Optional custom header. When provided, replaces the default title bar. */
  header?: React.ReactNode;
  /** Optional sticky footer (e.g. action buttons). */
  footer?: React.ReactNode;
  size?: Size;
  /** Hide the default close button (advanced — must provide your own). */
  hideClose?: boolean;
  className?: string;
  contentClassName?: string;
  children: React.ReactNode;
  ariaLabel?: string;
}

export function ResponsiveModal({
  open,
  onOpenChange,
  title,
  description,
  header,
  footer,
  size = "md",
  hideClose,
  className,
  contentClassName,
  children,
  ariaLabel,
}: ResponsiveModalProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          className={cn(
            "fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]",
            "data-[state=open]:animate-in data-[state=closed]:animate-out",
            "data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0",
          )}
        />
        <DialogPrimitive.Content
          aria-label={ariaLabel}
          style={{
            // Reserve space at the bottom for the virtual keyboard on mobile
            // so the focused input never sits behind it.
            paddingBottom: "var(--keyboard-inset, 0px)",
          }}
          className={cn(
            "fixed z-50 bg-card text-card-foreground shadow-2xl flex flex-col overflow-hidden",
            // Mobile: full viewport, slide-up
            "inset-0 h-[100dvh] w-full rounded-none border-0",
            "data-[state=open]:animate-in data-[state=closed]:animate-out",
            "data-[state=open]:slide-in-from-bottom data-[state=closed]:slide-out-to-bottom",
            // Desktop ≥ 640: centered modal
            "sm:inset-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2",
            "sm:h-auto sm:max-h-[88dvh] sm:w-[calc(100%-2rem)] sm:rounded-2xl sm:border sm:border-border",
            "sm:data-[state=open]:zoom-in-95 sm:data-[state=closed]:zoom-out-95",
            "sm:data-[state=open]:slide-in-from-bottom-2 sm:data-[state=closed]:slide-out-to-bottom-0",
            SIZE_MAX[size],
            className,
          )}
        >
          {/* Header */}
          {header ?? (
            <div
              className="shrink-0 flex items-center gap-3 px-4 sm:px-5 border-b border-border bg-card"
              style={{
                paddingTop: "calc(env(safe-area-inset-top) + 0.75rem)",
                paddingBottom: "0.75rem",
              }}
            >
              <div className="flex-1 min-w-0">
                {title && (
                  <DialogPrimitive.Title className="text-base font-semibold leading-tight truncate">
                    {title}
                  </DialogPrimitive.Title>
                )}
                {description && (
                  <DialogPrimitive.Description className="text-xs text-muted-foreground truncate mt-0.5">
                    {description}
                  </DialogPrimitive.Description>
                )}
              </div>
              {!hideClose && (
                <DialogPrimitive.Close
                  aria-label="Close"
                  className="h-11 w-11 sm:h-9 sm:w-9 rounded-md flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="h-5 w-5 sm:h-4 sm:w-4" />
                </DialogPrimitive.Close>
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
              className="shrink-0 border-t border-border bg-card px-4 sm:px-5 py-3"
              style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 0.75rem)" }}
            >
              {footer}
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
