import { useState, useEffect, useCallback, useRef } from "react";
import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { TASKS_KEY } from "@/hooks/useTasks";

type SyncStatus = "idle" | "syncing" | "success" | "error";

function formatLastSync(date: Date | null): string {
  if (!date) return "Never synced";
  const now = new Date();
  const diff = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (diff < 5) return "Just now";
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function SyncIndicator() {
  const qc = useQueryClient();
  const isFetching = useIsFetching();
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const [lastSyncLabel, setLastSyncLabel] = useState("Never synced");
  const [manualStatus, setManualStatus] = useState<SyncStatus>("idle");
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>();
  const prevFetching = useRef(isFetching);

  useEffect(() => {
    if (prevFetching.current > 0 && isFetching === 0) {
      setLastSync(new Date());
      setManualStatus("success");
      clearTimeout(timeoutRef.current);
      timeoutRef.current = setTimeout(() => setManualStatus("idle"), 2500);
    }
    prevFetching.current = isFetching;
  }, [isFetching]);

  useEffect(() => {
    const tick = () => setLastSyncLabel(formatLastSync(lastSync));
    tick();
    const id = setInterval(tick, 10_000);
    return () => clearInterval(id);
  }, [lastSync]);

  const handleSync = useCallback(() => {
    setManualStatus("syncing");
    qc.invalidateQueries({ queryKey: [TASKS_KEY] });
    qc.invalidateQueries({ queryKey: ["projects"] });
  }, [qc]);

  const status: SyncStatus = isFetching > 0 ? "syncing" : manualStatus;

  const dotClass =
    status === "syncing"
      ? "bg-primary animate-pulse"
      : status === "error"
        ? "bg-destructive"
        : "bg-emerald-500";

  const statusLabel =
    status === "syncing"
      ? "Syncing…"
      : status === "error"
        ? "Sync failed"
        : "Synced";

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          onClick={handleSync}
          disabled={status === "syncing"}
          className="hidden sm:inline-flex items-center justify-center h-5 w-5 rounded-full hover:bg-muted transition-colors"
          aria-label={`${statusLabel} — click to sync`}
        >
          <span className={cn("h-2 w-2 rounded-full", dotClass)} />
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="text-xs">
        <p className="font-medium">{statusLabel}</p>
        <p className="text-muted-foreground">{lastSyncLabel}</p>
        <p className="text-muted-foreground mt-0.5">Click to sync</p>
      </TooltipContent>
    </Tooltip>
  );
}

