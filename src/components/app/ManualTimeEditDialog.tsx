import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDurationShort, parseTimeInput, useTimer, type TimeEntry } from "@/hooks/useTimer";
import { toast } from "sonner";
import { Trash2, Clock, Check } from "lucide-react";
import { format, parseISO } from "date-fns";
import { cn } from "@/lib/utils";

export function ManualTimeEditDialog({
  open,
  onOpenChange,
  taskId,
  currentSeconds,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  taskId: string;
  currentSeconds: number;
}) {
  const { addManualSeconds, listEntriesForTask, deleteEntry } = useTimer();
  const [value, setValue] = useState(currentSeconds > 0 ? formatDurationShort(currentSeconds).replace(/\s/g, "") : "");
  const [busy, setBusy] = useState(false);
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [loadingEntries, setLoadingEntries] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const confirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Live total reflecting actual stored entries (and any local deletions)
  const [liveTotal, setLiveTotal] = useState<number>(currentSeconds);

  // Sync input + load entries whenever the dialog opens or the saved total changes
  useEffect(() => {
    if (!open) return;
    setValue(currentSeconds > 0 ? formatDurationShort(currentSeconds).replace(/\s/g, "") : "");
    setLiveTotal(currentSeconds);
    let cancelled = false;
    setLoadingEntries(true);
    listEntriesForTask(taskId)
      .then((list) => { if (!cancelled) setEntries(list); })
      .finally(() => { if (!cancelled) setLoadingEntries(false); });
    return () => { cancelled = true; };
  }, [open, taskId, currentSeconds, listEntriesForTask]);

  // Clear pending confirmation when dialog closes
  useEffect(() => {
    if (!open) {
      setConfirmId(null);
      if (confirmTimerRef.current) {
        clearTimeout(confirmTimerRef.current);
        confirmTimerRef.current = null;
      }
    }
  }, [open]);

  useEffect(() => () => {
    if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
  }, []);

  const requestDelete = (entry: TimeEntry) => {
    // Two-step confirm: first click arms (button turns red "Confirm?"), second click deletes.
    if (confirmId !== entry.id) {
      setConfirmId(entry.id);
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = setTimeout(() => setConfirmId(null), 3000);
      return;
    }
    if (confirmTimerRef.current) {
      clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = null;
    }
    setConfirmId(null);
    void handleDelete(entry);
  };

  const submit = async () => {
    const target = parseTimeInput(value);
    if (target === null || target < 0) {
      toast.error("Invalid format", { description: "Try 1h25, 85m or 5100s" });
      return;
    }
    setBusy(true);
    try {
      const delta = target - liveTotal;
      if (delta !== 0) {
        await addManualSeconds(taskId, delta);
      }
      toast.success("Time updated", { description: `Set to ${formatDurationShort(target)}` });
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (entry: TimeEntry) => {
    setDeletingId(entry.id);
    try {
      await deleteEntry(entry.id);
      const removed = entry.duration_seconds ?? 0;
      setEntries((prev) => prev.filter((e) => e.id !== entry.id));
      setLiveTotal((prev) => {
        const next = Math.max(0, prev - removed);
        setValue(next > 0 ? formatDurationShort(next).replace(/\s/g, "") : "");
        return next;
      });
      toast.success("Time entry deleted", {
        description: `Removed ${formatDurationShort(removed)}`,
      });
    } catch (err: any) {
      console.error("[ManualTimeEditDialog] delete failed", err);
      toast.error("Failed to delete entry", {
        description: err?.message ?? "Unknown error",
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" data-task-time-dialog>
        <DialogHeader>
          <DialogTitle>Edit time tracked</DialogTitle>
          <DialogDescription>Set the total time, or delete individual time entries.</DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label htmlFor="manual-time">New total</Label>
          <Input
            id="manual-time"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="1h25 · 85m · 5100s"
            autoFocus
            onKeyDown={(e) => { if (e.key === "Enter") void submit(); }}
          />
          <p className="text-xs text-muted-foreground">
            Currently: <span className="font-medium text-foreground">{formatDurationShort(liveTotal)}</span>
          </p>
        </div>

        {/* Time entries list */}
        <div className="space-y-2 pt-2">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Time entries {entries.length > 0 && <span className="font-medium normal-case text-muted-foreground/70">· {entries.length}</span>}
          </div>
          <div className="max-h-60 overflow-y-auto rounded-md border border-border divide-y divide-border">
            {loadingEntries ? (
              <div className="px-3 py-4 text-xs text-muted-foreground">Loading…</div>
            ) : entries.length === 0 ? (
              <div className="px-3 py-4 text-xs text-muted-foreground italic">No saved entries yet.</div>
            ) : (
              entries.map((entry) => {
                const started = entry.started_at ? parseISO(entry.started_at) : null;
                const dur = entry.duration_seconds ?? 0;
                const isManual = entry.kind === "manual";
                return (
                  <div
                    key={entry.id}
                    className={cn(
                      "flex items-center gap-2 px-3 py-2 text-xs",
                      deletingId === entry.id && "opacity-50",
                    )}
                  >
                    <Clock className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-foreground tabular-nums">
                        {formatDurationShort(dur)}
                        {isManual && (
                          <span className="ml-2 inline-block rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                            Manual
                          </span>
                        )}
                      </div>
                      {started && (
                        <div className="text-muted-foreground truncate">
                          {format(started, "MMM d, yyyy · HH:mm")}
                        </div>
                      )}
                    </div>
                    {confirmId === entry.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onMouseDown={(event) => event.stopPropagation()}
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            requestDelete(entry);
                          }}
                          disabled={deletingId === entry.id}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-destructive text-destructive-foreground text-[11px] font-medium hover:bg-destructive/90 transition-colors disabled:opacity-50"
                          aria-label="Confirm delete"
                        >
                          <Check className="h-3 w-3" />
                          Confirm
                        </button>
                        <button
                          type="button"
                          onMouseDown={(event) => event.stopPropagation()}
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
                            setConfirmId(null);
                          }}
                          className="px-2 py-1 rounded-md text-[11px] text-muted-foreground hover:bg-muted transition-colors"
                          aria-label="Cancel delete"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onMouseDown={(event) => event.stopPropagation()}
                        onClick={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          requestDelete(entry);
                        }}
                        disabled={deletingId === entry.id}
                        className="p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors disabled:opacity-50"
                        title="Delete this entry"
                        aria-label="Delete time entry"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} disabled={busy}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
