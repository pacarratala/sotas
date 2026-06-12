import { AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

interface JiraPriorityIconProps {
  priority: number;
  size?: "sm" | "md";
  showBackground?: boolean;
  className?: string;
}

const CONFIG: Record<number, { filled: number; color: string; emptyColor: string; bg: string; label: string; urgent?: boolean }> = {
  3: { filled: 3, color: "bg-red-500", emptyColor: "bg-red-500/20", bg: "bg-red-500/10", label: "High", urgent: true },
  2: { filled: 2, color: "bg-amber-500", emptyColor: "bg-amber-500/20", bg: "bg-amber-500/10", label: "Medium" },
  1: { filled: 1, color: "bg-blue-500", emptyColor: "bg-blue-500/20", bg: "bg-blue-500/10", label: "Low" },
};

const DOT_SIZES = {
  sm: "h-[6px] w-[6px]",
  md: "h-2 w-2",
};

export function getJiraPriorityLabel(priority: number): string {
  return CONFIG[priority]?.label ?? "None";
}

export default function JiraPriorityIcon({
  priority,
  size = "sm",
  showBackground = false,
  className,
}: JiraPriorityIconProps) {
  const cfg = CONFIG[priority];
  if (!cfg) return null;

  const dotSize = DOT_SIZES[size];

  const dots = (
    <span className={cn("inline-flex items-center gap-[4px]", className)}>
      {cfg.urgent && (
        <AlertTriangle className={cn(
          size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5",
          "text-red-500 mr-0.5"
        )} strokeWidth={2.5} />
      )}
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={cn(
            "rounded-full",
            dotSize,
            i < cfg.filled ? cfg.color : cfg.emptyColor
          )}
        />
      ))}
    </span>
  );

  if (showBackground) {
    return (
      <span className={cn("inline-flex items-center justify-center h-5 min-w-[20px] px-1.5 rounded", cfg.bg, className)}>
        {cfg.urgent && (
          <AlertTriangle className={cn(
            size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5",
            "text-red-500 mr-1"
          )} strokeWidth={2.5} />
        )}
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className={cn(
              "rounded-full mx-[1.5px]",
              dotSize,
              i < cfg.filled ? cfg.color : cfg.emptyColor
            )}
          />
        ))}
      </span>
    );
  }

  return dots;
}
