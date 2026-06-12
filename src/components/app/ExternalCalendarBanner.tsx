import { Calendar as CalendarIcon, X } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

const DISMISS_KEY = "sotas_external_cal_banner_dismissed";

interface Props {
  source: "google" | "microsoft";
  workspace: "personal" | "work";
}

export function ExternalCalendarBanner({ source, workspace }: Props) {
  const key = `${DISMISS_KEY}_${source}`;
  const [dismissed, setDismissed] = useState(() => {
    try { return localStorage.getItem(key) === "1"; } catch { return false; }
  });
  if (dismissed) return null;

  const dismiss = () => {
    try { localStorage.setItem(key, "1"); } catch { /* ignore */ }
    setDismissed(true);
  };

  const label = source === "google" ? "Google Calendar" : "Microsoft Outlook";
  const accent = source === "google"
    ? "bg-blue-500/10 border-blue-500/20 text-blue-500"
    : "bg-violet-500/10 border-violet-500/20 text-violet-500";

  return (
    <div className={cn("mx-3 mt-2 mb-1 rounded-lg border px-3 py-2 flex items-center gap-2.5", accent)}>
      <CalendarIcon className="h-4 w-4 shrink-0" />
      <p className="text-[12px] flex-1 min-w-0 truncate text-foreground">
        <span className="font-medium">Connect {label}</span>
        <span className="text-muted-foreground"> — see your {workspace} events alongside your tasks.</span>
      </p>
      <button
        onClick={dismiss}
        className="h-5 w-5 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-foreground/5 transition-colors shrink-0"
        aria-label="Dismiss"
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
}
