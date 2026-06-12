import { cn } from "@/lib/utils";
import type { TaskStatus } from "@/hooks/useTasks";
import { Circle, PauseCircle, Loader, Eye, CheckCircle2 } from "lucide-react";

const STATUS_CONFIG: Record<TaskStatus, { icon: typeof Circle; className: string }> = {
  todo: { icon: Circle, className: "text-muted-foreground" },
  on_hold: { icon: PauseCircle, className: "text-amber-500" },
  in_progress: { icon: Loader, className: "text-cyan-600" },
  review: { icon: Eye, className: "text-violet-500" },
  done: { icon: CheckCircle2, className: "text-emerald-500" },
};

interface StatusIconProps {
  status: TaskStatus;
  className?: string;
}

export default function StatusIcon({ status, className = "h-3.5 w-3.5" }: StatusIconProps) {
  const config = STATUS_CONFIG[status];
  const Icon = config.icon;
  return (
    <Icon
      className={cn(className, config.className)}
      strokeWidth={2}
    />
  );
}
