import { useEffect, useRef } from "react";
import { Wifi, WifiOff, Loader2, Cloud } from "lucide-react";
import { toast } from "sonner";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { cn } from "@/lib/utils";

export function NetworkStatusIndicator() {
  const { online, pending, flushing } = useNetworkStatus();
  const wasOffline = useRef(false);
  const lastPending = useRef(pending);

  // Toast on transitions
  useEffect(() => {
    if (!online && !wasOffline.current) {
      wasOffline.current = true;
      toast.warning("You're offline", {
        description: "Changes will sync automatically when you're back online.",
        id: "offline-status",
      });
    }
    if (online && wasOffline.current) {
      wasOffline.current = false;
      toast.success("Back online", {
        description: pending > 0 ? `Syncing ${pending} pending change${pending > 1 ? "s" : ""}…` : "All changes are saved.",
        id: "offline-status",
      });
    }
  }, [online, pending]);

  // Toast when queue fully drains after being non-empty
  useEffect(() => {
    if (lastPending.current > 0 && pending === 0 && online) {
      toast.success("All changes synced", { id: "offline-sync" });
    }
    lastPending.current = pending;
  }, [pending, online]);

  // Hide when everything is healthy
  if (online && pending === 0 && !flushing) return null;

  let label: string;
  let Icon = Cloud;
  let tone = "text-muted-foreground bg-muted/40 border-border";

  if (!online) {
    label = pending > 0 ? `Offline · ${pending} queued` : "Offline";
    Icon = WifiOff;
    tone = "text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900";
  } else if (flushing || pending > 0) {
    label = `Syncing${pending > 0 ? ` ${pending}` : "…"}`;
    Icon = Loader2;
    tone = "text-primary bg-primary-soft border-primary/30";
  } else {
    label = "Online";
    Icon = Wifi;
  }

  return (
    <span
      className={cn(
        "hidden md:inline-flex items-center gap-1.5 h-7 px-2 rounded-md border text-[11px] font-medium",
        tone
      )}
      title={label}
      aria-live="polite"
    >
      <Icon className={cn("h-3.5 w-3.5", flushing && "animate-spin")} />
      {label}
    </span>
  );
}
