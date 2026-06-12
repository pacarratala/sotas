import { useState } from "react";
import { Info, X } from "lucide-react";

const DISMISSED_KEY = "gcal-banner-dismissed";

export function GoogleCalendarBanner() {
  const [dismissed, setDismissed] = useState(
    () => localStorage.getItem(DISMISSED_KEY) === "1"
  );

  if (dismissed) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISSED_KEY, "1");
    setDismissed(true);
  };

  return (
    <div className="mx-3 mb-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 px-3 py-2 flex items-center gap-2.5">
      <Info className="h-4 w-4 text-emerald-500 shrink-0" />
      <p className="text-[12px] text-foreground leading-none flex-1 min-w-0 truncate">
        <span className="font-medium">Connect Google Calendar</span>
        <span className="text-muted-foreground"> — See your events alongside your tasks.</span>
        <button
          className="ml-1.5 font-semibold text-primary hover:text-primary/80 transition-colors"
        >
          Connect →
        </button>
      </p>
      <button
        onClick={dismiss}
        className="h-5 w-5 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-emerald-500/10 transition-colors shrink-0"
        aria-label="Dismiss"
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
}
