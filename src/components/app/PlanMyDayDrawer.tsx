import { useEffect, useMemo } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Sparkles, Loader2, X, Calendar as CalIcon, GripVertical } from "lucide-react";
import { usePlannerPreferences } from "@/hooks/usePlannerPreferences";
import type { PlanResult, ScheduledBlock } from "@/hooks/usePlanMyDay";
import type { Task } from "@/hooks/useTasks";
import type { ExternalEvent } from "@/hooks/useExternalCalendar";
import { cn } from "@/lib/utils";
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  closestCenter,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

interface PlanMyDayDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  date: Date;
  candidateTasks: Task[];
  lockedTasks: Task[];
  externalEvents: ExternalEvent[];
  updateTask: (id: string, patch: Partial<Task>) => Promise<unknown> | void;
  // lifted hook state
  loading: boolean;
  plan: PlanResult | null;
  setPlan: (p: PlanResult | null) => void;
  generatePlan: (params: {
    candidateTasks: Task[];
    lockedTasks: Task[];
    externalEvents: ExternalEvent[];
    preferences: ReturnType<typeof usePlannerPreferences>["prefs"];
    date: Date;
  }) => Promise<void> | void;
  applyPlan: (
    plan: PlanResult,
    candidateTasks: Task[],
    date: Date,
    updateTask: (id: string, patch: Partial<Task>) => Promise<unknown> | void
  ) => Promise<void> | void;
  onApplied?: (summary?: string) => void;
}

const PRIORITY_DOT: Record<number, string> = {
  0: "bg-blue-500",
  1: "bg-amber-500",
  2: "bg-red-500",
};

export function PlanMyDayDrawer({
  open,
  onOpenChange,
  date,
  candidateTasks,
  lockedTasks,
  externalEvents,
  updateTask,
  loading,
  plan,
  setPlan,
  generatePlan,
  applyPlan,
  onApplied,
}: PlanMyDayDrawerProps) {
  const { prefs, loaded: prefsLoaded } = usePlannerPreferences();

  // Auto-trigger when opened
  useEffect(() => {
    if (open && prefsLoaded && !plan && !loading) {
      generatePlan({
        candidateTasks,
        lockedTasks,
        externalEvents,
        preferences: prefs,
        date,
      });
    }
    if (!open) {
      setPlan(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, prefsLoaded]);

  const taskById = useMemo(() => {
    const m = new Map<string, Task>();
    candidateTasks.forEach((t) => m.set(t.id, t));
    return m;
  }, [candidateTasks]);

  const handleApply = async () => {
    if (!plan) return;
    const summary = plan.summary;
    await applyPlan(plan, candidateTasks, date, updateTask);
    onApplied?.(summary);
    onOpenChange(false);
  };

  const handleRegenerate = () => {
    setPlan(null);
    generatePlan({
      candidateTasks,
      lockedTasks,
      externalEvents,
      preferences: prefs,
      date,
    });
  };

  const removeBlock = (taskId: string) => {
    if (!plan) return;
    setPlan({
      summary: plan.summary,
      scheduled: plan.scheduled.filter((b) => b.taskId !== taskId),
      unscheduled: [
        ...plan.unscheduled,
        { taskId, recommendation: "Removed from today" },
      ],
    });
  };

  // DnD reorder: arrayMove the blocks, then reassign startTimes from the
  // original time-ordered slots (durations also reassigned to keep slots
  // identical on the calendar).
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  const handleDragEnd = (e: DragEndEvent) => {
    if (!plan) return;
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const oldIndex = plan.scheduled.findIndex((b) => b.taskId === active.id);
    const newIndex = plan.scheduled.findIndex((b) => b.taskId === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    // Original time-ordered slots
    const slots = [...plan.scheduled]
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
      .map((b) => ({ startTime: b.startTime, durationMinutes: b.durationMinutes }));
    // Move tasks (preserve current order, then reassign slots by index)
    const ordered = arrayMove(plan.scheduled, oldIndex, newIndex);
    const reassigned: ScheduledBlock[] = ordered.map((b, i) => ({
      taskId: b.taskId,
      reason: b.reason,
      startTime: slots[i]?.startTime ?? b.startTime,
      durationMinutes: slots[i]?.durationMinutes ?? b.durationMinutes,
    }));
    setPlan({ summary: plan.summary, scheduled: reassigned, unscheduled: plan.unscheduled });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-[440px] flex flex-col p-0">
        <SheetHeader className="px-5 pt-5 pb-3 border-b">
          <SheetTitle className="flex items-center gap-2 text-base">
            <Sparkles className="h-4 w-4 text-primary" />
            Plan my day
          </SheetTitle>
          <SheetDescription className="text-xs">
            Drag blocks to reorder, then apply. Existing meetings stay locked.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loading && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Analyzing your tasks…
              </div>
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-14 rounded-md bg-muted/40 animate-pulse" />
              ))}
            </div>
          )}

          {!loading && plan && (
            <>
              {plan.summary && (
                <div className="mb-3 rounded-md border border-primary/20 bg-primary/5 px-3 py-2 flex items-start gap-2">
                  <Sparkles className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                  <p className="text-[12px] leading-snug text-foreground">{plan.summary}</p>
                </div>
              )}
              {plan.scheduled.length === 0 ? (
                <div className="text-sm text-muted-foreground py-8 text-center">
                  No tasks could be scheduled today.
                </div>
              ) : (
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                  <SortableContext items={plan.scheduled.map((b) => b.taskId)} strategy={verticalListSortingStrategy}>
                    <ul className="space-y-2">
                      {plan.scheduled.map((block) => {
                        const t = taskById.get(block.taskId);
                        if (!t) return null;
                        return (
                          <SortableBlock
                            key={block.taskId}
                            block={block}
                            task={t}
                            onRemove={() => removeBlock(block.taskId)}
                          />
                        );
                      })}
                    </ul>
                  </SortableContext>
                </DndContext>
              )}

              {plan.unscheduled.length > 0 && (
                <div className="mt-6">
                  <h3 className="text-[11px] uppercase tracking-wide text-muted-foreground font-semibold mb-2">
                    Couldn't fit today
                  </h3>
                  <ul className="space-y-1.5">
                    {plan.unscheduled.map((u) => {
                      const t = taskById.get(u.taskId);
                      if (!t) return null;
                      return (
                        <li
                          key={u.taskId}
                          className="rounded-md bg-muted/40 px-3 py-2 text-[13px]"
                        >
                          <div className="font-medium truncate">{t.title}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {u.recommendation}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </>
          )}

          {!loading && !plan && (
            <div className="text-sm text-muted-foreground py-8 text-center">
              <CalIcon className="h-6 w-6 mx-auto mb-2 opacity-40" />
              Press the button below to build your plan.
            </div>
          )}
        </div>

        <div className="border-t px-5 py-3 flex items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleRegenerate}
            disabled={loading}
          >
            Regenerate
          </Button>
          <div className="flex items-center gap-2">
            <Button variant="destructive" size="sm" onClick={() => onOpenChange(false)}>
              Discard
            </Button>
            <Button
              size="sm"
              onClick={handleApply}
              disabled={loading || !plan || plan.scheduled.length === 0}
            >
              Apply plan
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function SortableBlock({
  block,
  task,
  onRemove,
}: {
  block: ScheduledBlock;
  task: Task;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: block.taskId });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };
  const dot = PRIORITY_DOT[task.priority] ?? "bg-muted-foreground/40";
  return (
    <li
      ref={setNodeRef}
      style={style}
      className="group rounded-md border border-border bg-card hover:bg-accent/30 transition-colors p-3"
    >
      <div className="flex items-start gap-2">
        <button
          {...attributes}
          {...listeners}
          className="opacity-30 group-hover:opacity-100 transition-opacity p-1 -ml-1 cursor-grab active:cursor-grabbing"
          aria-label="Drag to reorder"
        >
          <GripVertical className="h-3.5 w-3.5 text-muted-foreground" />
        </button>
        <div className="flex flex-col items-center pt-0.5 min-w-[44px]">
          <span className="text-[12px] font-mono font-semibold tabular-nums text-foreground">
            {block.startTime}
          </span>
          <span className="text-[10px] text-muted-foreground">
            {block.durationMinutes}m
          </span>
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", dot)} />
            <span className="text-sm font-medium leading-tight truncate">
              {task.title}
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground mt-1 leading-snug">
            {block.reason}
          </p>
        </div>
        <button
          onClick={onRemove}
          className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-muted"
          aria-label="Exclude"
        >
          <X className="h-3.5 w-3.5 text-muted-foreground" />
        </button>
      </div>
    </li>
  );
}
