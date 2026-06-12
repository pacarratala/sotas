import { useState } from "react";
import { AlertTriangle, ArrowRight, Archive, Scissors, Calendar, Loader2, Sparkles } from "lucide-react";
import { useTaskAI } from "@/hooks/useTaskAI";
import type { Task } from "@/hooks/useTasks";
import { cn } from "@/lib/utils";
import { usePlan } from "@/hooks/usePlan";

const ACTION_ICONS = {
  reschedule: Calendar,
  split: Scissors,
  archive: Archive,
  keep: ArrowRight,
};

const ACTION_COLORS = {
  reschedule: "text-blue-500",
  split: "text-amber-500",
  archive: "text-muted-foreground",
  keep: "text-emerald-500",
};

interface Props {
  overdueTasks: Task[];
  onReschedule: (taskId: string, date: string) => void;
  onArchive: (taskId: string) => void;
}

export function OverdueAISuggestions({ overdueTasks, onReschedule, onArchive }: Props) {
  const { getOverdueSuggestions, loading } = useTaskAI();
  const [suggestions, setSuggestions] = useState<Array<{
    taskTitle: string;
    action: "reschedule" | "split" | "archive" | "keep";
    newDate?: string;
    reason: string;
  }> | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const { isFree } = usePlan();

  if (overdueTasks.length === 0 || dismissed || isFree) return null;

  const handleFetch = async () => {
    const result = await getOverdueSuggestions(overdueTasks);
    if (result) setSuggestions(result);
  };

  const handleApply = (suggestion: typeof suggestions extends (infer T)[] | null ? T : never) => {
    const task = overdueTasks.find((t) => t.title === suggestion.taskTitle);
    if (!task) return;

    if (suggestion.action === "reschedule" && suggestion.newDate) {
      onReschedule(task.id, suggestion.newDate);
    } else if (suggestion.action === "archive") {
      onArchive(task.id);
    }
    // Remove applied suggestion
    setSuggestions((prev) => prev?.filter((s) => s.taskTitle !== suggestion.taskTitle) ?? null);
  };

  return (
    <div className="mx-3 mb-2">
      {!suggestions ? (
        <button
          onClick={handleFetch}
          disabled={loading}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-500/5 border border-amber-500/15 text-[12px] text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 transition-colors disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          <span className="font-medium">
            {loading ? "Analyzing overdue tasks…" : `Get AI suggestions for ${overdueTasks.length} overdue task${overdueTasks.length > 1 ? "s" : ""}`}
          </span>
        </button>
      ) : suggestions.length > 0 ? (
        <div className="rounded-lg bg-amber-500/5 border border-amber-500/15 overflow-hidden">
          <div className="flex items-center justify-between px-3 py-2 border-b border-amber-500/10">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
              <span className="text-[12px] font-medium text-foreground">AI Suggestions</span>
            </div>
            <button
              onClick={() => setDismissed(true)}
              className="text-[10px] text-muted-foreground hover:text-foreground"
            >
              Dismiss
            </button>
          </div>
          <div className="divide-y divide-amber-500/10">
            {suggestions.map((s, i) => {
              const Icon = ACTION_ICONS[s.action];
              return (
                <div key={i} className="flex items-center gap-2 px-3 py-2">
                  <Icon className={cn("h-3.5 w-3.5 shrink-0", ACTION_COLORS[s.action])} />
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-medium text-foreground truncate">{s.taskTitle}</p>
                    <p className="text-[10px] text-muted-foreground truncate">{s.reason}</p>
                  </div>
                  {(s.action === "reschedule" || s.action === "archive") && (
                    <button
                      onClick={() => handleApply(s)}
                      className="shrink-0 text-[10px] font-medium px-2 py-1 rounded bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                    >
                      Apply
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
