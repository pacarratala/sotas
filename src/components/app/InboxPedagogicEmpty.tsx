import { Inbox as InboxIcon, Sparkles, Calendar, Clock, Hash } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

const HINTS = [
  { icon: Calendar, label: "tomorrow", desc: "Set a due date" },
  { icon: Clock, label: "at 5pm", desc: "Add a time" },
  { icon: Hash, label: "#project", desc: "Tag a project" },
  { icon: Sparkles, label: "!high", desc: "Set priority" },
];

interface Props {
  onFocusInput: () => void;
}

export function InboxPedagogicEmpty({ onFocusInput }: Props) {
  return (
    <div className="h-full flex flex-col items-center justify-center px-6 text-center animate-empty-enter">
      <div className="relative mb-5">
        <div className="h-16 w-16 rounded-2xl bg-primary-soft/60 text-primary flex items-center justify-center shadow-sm motion-safe:animate-float">
          <InboxIcon className="h-8 w-8" strokeWidth={1.75} />
        </div>
        <div className="absolute inset-0 h-16 w-16 rounded-2xl bg-primary/10 blur-xl motion-safe:animate-pulse-subtle" />
      </div>

      <h2 className="text-lg font-semibold text-foreground mb-1">Your inbox is empty</h2>
      <p className="text-sm text-muted-foreground max-w-md mb-6 leading-relaxed">
        Capture anything that needs doing. Type naturally — Sotas will understand.
      </p>

      {/* Ghost input — click to focus the real one above */}
      <button
        onClick={onFocusInput}
        className="group w-full max-w-md text-left px-3 py-2.5 rounded-md border border-dashed border-border bg-muted/20 hover:bg-muted/40 hover:border-primary/40 transition-colors mb-4"
      >
        <div className="flex items-center gap-2">
          <div className="h-4 w-4 rounded-[4px] border-[1.5px] border-muted-foreground/40 shrink-0" />
          <span className="text-[14px] text-muted-foreground/70 group-hover:text-muted-foreground italic">
            Try: "Buy groceries tomorrow at 5pm"
          </span>
          <span className="ml-auto text-[10px] font-mono text-muted-foreground/60 px-1.5 py-0.5 rounded border border-border">↵</span>
        </div>
      </button>

      <TooltipProvider delayDuration={150}>
        <div className="flex flex-wrap items-center justify-center gap-2 max-w-md">
          {HINTS.map((h) => (
            <Tooltip key={h.label}>
              <TooltipTrigger asChild>
                <span className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded-full bg-muted/40 border border-border text-muted-foreground hover:text-foreground hover:border-primary/30 transition-colors cursor-help">
                  <h.icon className="h-3 w-3" />
                  {h.label}
                </span>
              </TooltipTrigger>
              <TooltipContent side="bottom">{h.desc}</TooltipContent>
            </Tooltip>
          ))}
        </div>
      </TooltipProvider>

      <p className="text-[11px] text-muted-foreground/70 mt-5">
        Press <span className="font-mono px-1 py-0.5 rounded bg-muted border border-border">/</span> for shortcuts and slash commands.
      </p>
    </div>
  );
}
