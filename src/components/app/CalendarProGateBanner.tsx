import { useState } from "react";
import { Link } from "react-router-dom";
import { Lock, Sparkles, X } from "lucide-react";
import { UpgradeModal } from "@/components/app/UpgradeModal";

const DISMISS_KEY = "sotas_pro_calendar_banner_dismissed";

function readDismissed(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeDismissed(map: Record<string, boolean>) {
  try {
    localStorage.setItem(DISMISS_KEY, JSON.stringify(map));
  } catch {
    /* ignore */
  }
}

interface Props {
  provider: "google" | "microsoft";
}

export function CalendarProGateBanner({ provider }: Props) {
  const [dismissed, setDismissed] = useState<boolean>(() => !!readDismissed()[provider]);
  const [learnOpen, setLearnOpen] = useState(false);

  if (dismissed) return null;

  const label = provider === "google" ? "Google Calendar" : "Outlook & Teams";

  const handleDismiss = () => {
    const map = readDismissed();
    map[provider] = true;
    writeDismissed(map);
    setDismissed(true);
  };

  return (
    <div className="mx-3 mt-2 mb-1 rounded-md border border-primary/30 bg-primary/5 px-3 py-2 flex items-center gap-3 text-[12px]">
      <div className="shrink-0 h-7 w-7 rounded bg-primary/15 text-primary inline-flex items-center justify-center">
        <Lock className="h-3.5 w-3.5" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="font-medium text-foreground">
          {label} sync is a Pro feature
        </div>
        <div className="text-muted-foreground truncate">
          Upgrade to overlay your meetings directly in Today.
        </div>
      </div>
      <Link
        to="/redeem"
        className="shrink-0 inline-flex items-center gap-1.5 h-7 px-2.5 rounded btn-sotas text-[11px] font-medium"
      >
        <Sparkles className="h-3 w-3" /> Upgrade to Pro
      </Link>
      <button
        type="button"
        onClick={() => setLearnOpen(true)}
        className="shrink-0 text-[11px] text-muted-foreground hover:text-foreground underline-offset-2 hover:underline"
      >
        Learn more
      </button>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss"
        className="shrink-0 h-6 w-6 rounded inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted"
      >
        <X className="h-3.5 w-3.5" />
      </button>
      <UpgradeModal
        open={learnOpen}
        onOpenChange={setLearnOpen}
        feature={`${label} sync`}
      />
    </div>
  );
}
