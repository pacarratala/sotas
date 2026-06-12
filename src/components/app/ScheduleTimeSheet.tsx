import { useEffect, useState, useCallback } from "react";
import { format, parseISO } from "date-fns";
import { Calendar as CalendarIcon, Clock, Timer, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Compact mobile-friendly "schedule a task" sheet.
 *
 * Trigger globally:
 *   window.dispatchEvent(new CustomEvent("sotas:schedule-task", {
 *     detail: { taskId, title, date?, time?, duration? }
 *   }));
 *
 * On confirm, dispatches:
 *   window.dispatchEvent(new CustomEvent("sotas:schedule-task-commit", {
 *     detail: { taskId, date, time, duration }   // time === null = unschedule
 *   }));
 *
 * Today.tsx mounts this once and listens for the commit event to call updateTask.
 */
export type ScheduleSheetDetail = {
  taskId: string;
  title?: string;
  date?: string | null;        // yyyy-MM-dd
  time?: string | null;        // HH:mm or HH:mm:ss
  duration?: number | null;    // minutes
};

const DURATION_PRESETS = [15, 30, 45, 60, 90, 120];

export function ScheduleTimeSheet() {
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<ScheduleSheetDetail | null>(null);
  const [date, setDate] = useState<string>(format(new Date(), "yyyy-MM-dd"));
  const [time, setTime] = useState<string>("09:00");
  const [duration, setDuration] = useState<number>(30);

  useEffect(() => {
    const handler = (e: Event) => {
      const ce = e as CustomEvent<ScheduleSheetDetail>;
      const d = ce.detail;
      if (!d?.taskId) return;
      setDetail(d);
      setDate(d.date ?? format(new Date(), "yyyy-MM-dd"));
      // Default to the next 15-min boundary if no time provided
      const fallback = (() => {
        const now = new Date();
        const m = Math.ceil(now.getMinutes() / 15) * 15;
        const h = now.getHours() + (m === 60 ? 1 : 0);
        return `${String(h % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
      })();
      setTime((d.time ?? fallback).slice(0, 5));
      setDuration(d.duration ?? 30);
      setOpen(true);
    };
    window.addEventListener("sotas:schedule-task", handler);
    return () => window.removeEventListener("sotas:schedule-task", handler);
  }, []);

  const commit = useCallback(
    (timeValue: string | null) => {
      if (!detail) return;
      window.dispatchEvent(
        new CustomEvent("sotas:schedule-task-commit", {
          detail: {
            taskId: detail.taskId,
            date,
            time: timeValue ? `${timeValue.slice(0, 5)}:00` : null,
            duration,
          },
        }),
      );
      setOpen(false);
    },
    [detail, date, duration],
  );

  const dayLabel = (() => {
    try {
      const d = parseISO(date);
      const today = format(new Date(), "yyyy-MM-dd");
      if (date === today) return "Today";
      return format(d, "EEE d MMM");
    } catch {
      return date;
    }
  })();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-sm p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-4 pt-4 pb-2">
          <DialogTitle className="text-base">Schedule task</DialogTitle>
          {detail?.title && (
            <DialogDescription className="truncate text-xs">{detail.title}</DialogDescription>
          )}
        </DialogHeader>

        <div className="px-4 pb-3 space-y-3">
          {/* Date */}
          <div className="space-y-1">
            <label className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              <CalendarIcon className="h-3 w-3" /> Date
            </label>
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="h-10 text-sm tabular-nums"
            />
            <p className="text-[11px] text-muted-foreground">{dayLabel}</p>
          </div>

          {/* Time */}
          <div className="space-y-1">
            <label className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              <Clock className="h-3 w-3" /> Start time
            </label>
            <Input
              type="time"
              step={900}
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="h-10 text-sm tabular-nums"
            />
          </div>

          {/* Duration */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              <Timer className="h-3 w-3" /> Duration
            </label>
            <div className="flex flex-wrap gap-1.5">
              {DURATION_PRESETS.map((min) => {
                const active = duration === min;
                return (
                  <button
                    key={min}
                    type="button"
                    onClick={() => setDuration(min)}
                    className={cn(
                      "h-8 px-2.5 rounded-md text-xs font-medium border transition-colors tabular-nums",
                      active
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background text-foreground border-border hover:bg-muted",
                    )}
                  >
                    {min < 60 ? `${min}m` : `${min / 60}h${min % 60 ? ` ${min % 60}m` : ""}`}
                  </button>
                );
              })}
              <Input
                type="number"
                min={15}
                max={480}
                step={15}
                value={duration}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v) && v >= 15 && v <= 480) setDuration(v);
                }}
                className="h-8 w-20 text-xs tabular-nums"
              />
            </div>
          </div>
        </div>

        <DialogFooter className="px-4 py-3 border-t border-border bg-muted/30 flex-row gap-2">
          {detail?.time && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => commit(null)}
              className="text-xs text-muted-foreground hover:text-destructive mr-auto"
            >
              <X className="h-3.5 w-3.5 mr-1" /> Unschedule
            </Button>
          )}
          <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="button" size="sm" onClick={() => commit(time)}>
            Schedule
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
