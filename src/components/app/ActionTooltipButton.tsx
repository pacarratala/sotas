import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface ActionTooltipButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  side?: "top" | "bottom" | "left" | "right";
}

/**
 * A button that forwards its ref (required by Radix asChild) and shows a
 * Radix Tooltip on hover. Use as a direct child of PopoverTrigger, 
 * DropdownMenuTrigger, or any Radix trigger that needs `asChild`.
 */
const ActionTooltipButton = forwardRef<HTMLButtonElement, ActionTooltipButtonProps>(
  ({ label, side = "top", children, className, ...props }, ref) => (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          ref={ref}
          className={cn(
            "text-muted-foreground/60 hover:text-foreground p-0.5 rounded hover:bg-muted",
            className
          )}
          aria-label={label}
          {...props}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent side={side} className="text-xs">
        {label}
      </TooltipContent>
    </Tooltip>
  )
);

ActionTooltipButton.displayName = "ActionTooltipButton";

export { ActionTooltipButton };
