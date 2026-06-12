import { useNavigate } from "react-router-dom";
import { Check, Sparkles, X, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGettingStarted } from "@/hooks/useGettingStarted";
import { cn } from "@/lib/utils";

const ROUTES: Record<string, string> = {
  task: "/inbox",
  project: "/inbox",
  complete: "/today",
  calendar: "/connections",
  plan: "/today",
  timer: "/today",
  note: "/notes",
  invite: "/teams",
};

export function GettingStartedChecklist({ onClose }: { onClose?: () => void }) {
  const navigate = useNavigate();
  const { items, completed, total, visible, dismiss } = useGettingStarted();

  if (!visible) return null;

  const pct = Math.round((completed / total) * 100);

  return (
    <div className="w-[340px] overflow-hidden rounded-xl">
      {/* Brand gradient header */}
      <div className="relative bg-sotas px-4 pt-3.5 pb-3 text-white">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-lg bg-white/15 backdrop-blur flex items-center justify-center">
              <Sparkles className="h-3.5 w-3.5" />
            </div>
            <div>
              <div className="text-[13px] font-semibold tracking-tight leading-tight">Getting started</div>
              <div className="text-[10px] font-mono uppercase tracking-[0.1em] text-white/70">
                {completed} of {total} complete
              </div>
            </div>
          </div>
          <button
            onClick={() => { dismiss(); onClose?.(); }}
            className="h-6 w-6 rounded-md flex items-center justify-center text-white/70 hover:text-white hover:bg-white/15 transition-colors"
            aria-label="Dismiss checklist"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
        {/* Progress bar */}
        <div className="mt-3 h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
          <div
            className="h-full rounded-full bg-white transition-all duration-500 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <div className="bg-popover p-2">
        <ul className="space-y-0.5">
          {items.map((item, i) => (
            <li key={item.id}>
              <button
                onClick={() => { if (!item.done) { navigate(ROUTES[item.id] ?? "/inbox"); onClose?.(); } }}
                className={cn(
                  "w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-[13px] transition-all group",
                  item.done
                    ? "text-muted-foreground"
                    : "hover:bg-accent text-foreground cursor-pointer"
                )}
                disabled={item.done}
              >
                <span
                  className={cn(
                    "shrink-0 h-5 w-5 rounded-full flex items-center justify-center text-[10px] font-mono transition-all",
                    item.done
                      ? "bg-sotas text-white"
                      : "border border-border text-muted-foreground group-hover:border-primary/40 group-hover:text-foreground"
                  )}
                >
                  {item.done ? <Check className="h-3 w-3" strokeWidth={3} /> : i + 1}
                </span>
                <span className={cn("flex-1 truncate", item.done && "line-through opacity-70")}>
                  {item.label}
                </span>
                {!item.done && (
                  <ArrowRight className="h-3 w-3 text-muted-foreground/40 group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0" />
                )}
              </button>
            </li>
          ))}
        </ul>

        {completed === total && (
          <div className="mt-2 p-2.5 rounded-lg bg-sotas text-white text-[12px] text-center font-medium">
            ✨ You're all set. Nice work!
          </div>
        )}

        <Button
          variant="ghost"
          size="sm"
          className="w-full mt-1.5 text-[11px] text-muted-foreground hover:text-foreground font-mono uppercase tracking-wider"
          onClick={() => { dismiss(); onClose?.(); }}
        >
          Hide checklist
        </Button>
      </div>
    </div>
  );
}
