import { useState, useEffect } from "react";
import { Sparkles, ChevronDown, ChevronUp, Target, Loader2, RefreshCw } from "lucide-react";
import { useTaskAI } from "@/hooks/useTaskAI";
import type { Task } from "@/hooks/useTasks";
import { cn } from "@/lib/utils";

export function DailySummaryBanner({ tasks }: { tasks: Task[] }) {
  const [expanded, setExpanded] = useState(false);
  const [summary, setSummary] = useState<{
    greeting: string;
    summary: string;
    tips: string[];
    focusTask?: string;
  } | null>(null);
  const { getDailySummary, loading } = useTaskAI();
  const [dismissed, setDismissed] = useState(false);

  const fetchSummary = async () => {
    const result = await getDailySummary(tasks);
    if (result) setSummary(result);
  };

  useEffect(() => {
    // Only auto-fetch once when there are tasks
    if (tasks.length > 0 && !summary && !dismissed) {
      fetchSummary();
    }
  }, [tasks.length > 0]);

  if (dismissed || tasks.length === 0) return null;

  return (
    <div className="mx-3 mb-2 rounded-lg bg-primary/5 border border-primary/15 overflow-hidden transition-all">
      <button
        onClick={() => setExpanded((e) => !e)}
        className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-primary/5 transition-colors"
      >
        <Sparkles className="h-4 w-4 text-primary shrink-0" />
        <span className="flex-1 text-[12px] font-medium text-foreground truncate">
          {loading ? "Generating your daily briefing…" : summary?.greeting ?? "AI Daily Briefing"}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {loading && <Loader2 className="h-3 w-3 animate-spin text-primary" />}
          <button
            onClick={(e) => { e.stopPropagation(); fetchSummary(); }}
            className="h-5 w-5 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-primary/10"
            aria-label="Refresh"
          >
            <RefreshCw className="h-3 w-3" />
          </button>
          {expanded ? <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" /> : <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />}
        </div>
      </button>

      {expanded && summary && (
        <div className="px-3 pb-3 space-y-2 animate-in slide-in-from-top-1 duration-200">
          <p className="text-[12px] text-muted-foreground">{summary.summary}</p>

          {summary.focusTask && (
            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-primary/10 border border-primary/15">
              <Target className="h-3.5 w-3.5 text-primary shrink-0" />
              <span className="text-[11px] font-medium text-foreground">
                Focus: {summary.focusTask}
              </span>
            </div>
          )}

          <ul className="space-y-1">
            {summary.tips.map((tip, i) => (
              <li key={i} className="flex items-start gap-2 text-[11px] text-muted-foreground">
                <span className="text-primary font-semibold mt-px">•</span>
                <span>{tip}</span>
              </li>
            ))}
          </ul>

          <button
            onClick={() => setDismissed(true)}
            className="text-[10px] text-muted-foreground hover:text-foreground transition-colors"
          >
            Dismiss for today
          </button>
        </div>
      )}
    </div>
  );
}
