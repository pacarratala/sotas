import { Inbox } from "lucide-react";
import { cn } from "@/lib/utils";

export function RightRail({
  inboxOpen,
  onToggleInbox,
}: {
  inboxOpen: boolean;
  onToggleInbox: () => void;
}) {
  return (
    <div className="w-10 border-l border-border flex flex-col items-center py-2 gap-1 bg-background shrink-0">
      <button
        onClick={onToggleInbox}
        className={cn(
          "mt-2 px-1.5 py-3 rounded-md flex flex-col items-center gap-1.5 text-[11px] hover:bg-muted",
          inboxOpen ? "bg-muted text-foreground" : "text-muted-foreground"
        )}
        aria-label="Toggle Inbox panel"
      >
        <Inbox className="h-4 w-4" />
        <span className="[writing-mode:vertical-rl] rotate-180 tracking-wide">Inbox</span>
      </button>
    </div>
  );
}
