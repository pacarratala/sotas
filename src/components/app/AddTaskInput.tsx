import { useMemo, useState, useRef, useEffect, useCallback } from "react";
import { Plus, CalendarDays, Hourglass, Hash, Check, Folder, Clock, Repeat, Loader2, Sparkles, HelpCircle, Bell, Flag, User2 } from "lucide-react";
import { toast } from "sonner";
import { FolderInitial } from "./FolderInitial";
import type { Recurrence } from "@/hooks/useTasks";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { addDays, addWeeks, format, nextMonday, startOfWeek, startOfMonth, addMonths, getISOWeek, endOfWeek, parse, isValid } from "date-fns";
import { useAuth } from "@/hooks/useAuth";
import { useProjects } from "@/hooks/useProjects";
import { cn } from "@/lib/utils";
import { parseNaturalTask } from "@/lib/nlpTaskParser";
import { useTaskAI } from "@/hooks/useTaskAI";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

const DURATIONS = [10, 15, 20, 30, 45, 60, 90, 120];

const TIME_SLOTS = Array.from({ length: 24 * 2 }, (_, i) => {
  const h = Math.floor(i / 2);
  const m = i % 2 === 0 ? "00" : "30";
  return `${String(h).padStart(2, "0")}:${m}`;
});

function tryParseInput(input: string): { date?: Date; time?: string } | null {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return null;

  // Try time patterns: "14:30", "14h30", "2pm", "14h"
  const timeMatch = trimmed.match(/^(\d{1,2})[h:](\d{2})$/);
  if (timeMatch) {
    const h = parseInt(timeMatch[1]);
    const m = parseInt(timeMatch[2]);
    if (h >= 0 && h < 24 && m >= 0 && m < 60) {
      return { time: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}` };
    }
  }
  const hourOnly = trimmed.match(/^(\d{1,2})h$/);
  if (hourOnly) {
    const h = parseInt(hourOnly[1]);
    if (h >= 0 && h < 24) return { time: `${String(h).padStart(2, "0")}:00` };
  }

  // Named shortcuts
  const today = new Date();
  if (trimmed === "today") return { date: today };
  if (trimmed === "tomorrow") return { date: addDays(today, 1) };

  // Try date: "1 may", "may 1", "01/05"
  for (const fmt of ["d MMMM", "MMMM d", "dd/MM", "d/M", "dd-MM", "yyyy-MM-dd"]) {
    const parsed = parse(trimmed, fmt, new Date());
    if (isValid(parsed)) return { date: parsed };
  }

  return null;
}

export function AddTaskInput({
  onAdd,
  onTaskCreated,
  shortcut = "C",
}: {
  onAdd: (
    title: string,
    extras?: { date?: Date | null; time?: string | null; duration?: number | null; projectId?: string | null; recurrence?: Recurrence; priority?: number; reminderAt?: Date | null }
  ) => Promise<string | null | undefined> | string | null | undefined | void;
  onTaskCreated?: (id: string, rect: DOMRect) => void;
  shortcut?: string;
}) {
  const skipOpenRef = useRef(false);
  const [val, setVal] = useState("");
  const [focus, setFocus] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [titleTouched, setTitleTouched] = useState(false);

  const [date, setDate] = useState<Date | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [recurrence, setRecurrence] = useState<Recurrence>("none");
  const [priority, setPriority] = useState<number>(0);
  const [reminderAt, setReminderAt] = useState<Date | null>(null);

  // Slash command menu
  const [slashOpen, setSlashOpen] = useState(false);
  const [slashQuery, setSlashQuery] = useState("");
  const [slashIdx, setSlashIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const [openDate, setOpenDate] = useState(false);
  const [openDur, setOpenDur] = useState(false);
  const [openProj, setOpenProj] = useState(false);
  const [openRecurrence, setOpenRecurrence] = useState(false);
  const [projectQuery, setProjectQuery] = useState("");
  const [dateQuery, setDateQuery] = useState("");
  const [showTimePicker, setShowTimePicker] = useState(false);
  const timeListRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const { user } = useAuth();
  const { projects, createProject } = useProjects(user?.id ?? null);

  const { autoCategorize, loading: aiLoading } = useTaskAI();
  const [aiProjectSuggestion, setAiProjectSuggestion] = useState<{ id: string; name: string } | null>(null);
  const [nlpPreview, setNlpPreview] = useState<string | null>(null);
  const nlpTimeoutRef = useRef<ReturnType<typeof setTimeout>>();

  const userInitial = (user?.email?.[0] ?? "?").toUpperCase();
  const anyPopoverOpen = openDate || openDur || openProj || openRecurrence;
  const expanded = focus || !!val || anyPopoverOpen;

  const today = new Date();
  const datePresets = useMemo(
    () => [
      { label: "Today", date: today, hint: format(today, "EEE") },
      { label: "Tomorrow", date: addDays(today, 1), hint: format(addDays(today, 1), "EEE") },
      {
        label: "This week",
        date: startOfWeek(today, { weekStartsOn: 1 }),
        hint: `W${getISOWeek(today)}, ${format(startOfWeek(today, { weekStartsOn: 1 }), "d")}-${format(endOfWeek(today, { weekStartsOn: 1 }), "d MMM")}`,
      },
      {
        label: "Next week",
        date: nextMonday(today),
        hint: `W${getISOWeek(addWeeks(today, 1))}, ${format(nextMonday(today), "d")}-${format(endOfWeek(nextMonday(today), { weekStartsOn: 1 }), "d MMM")}`,
      },
      { label: "Next month", date: startOfMonth(addMonths(today, 1)), hint: format(addMonths(today, 1), "MMM") },
    ],
    []
  );

  const filteredTimeSlots = useMemo(() => {
    if (!dateQuery.trim()) return [];
    return TIME_SLOTS.filter((t) => t.startsWith(dateQuery.trim()));
  }, [dateQuery]);

  const selectedProject = projects.find((p) => p.id === projectId);
  const filteredProjects = projects.filter((p) =>
    p.name.toLowerCase().includes(projectQuery.toLowerCase())
  );
  const exactMatch = projects.some((p) => p.name.toLowerCase() === projectQuery.toLowerCase().trim());
  const lastSubmitted = useRef("");
  const titleError: string | null = null;

  const reset = () => {
    setVal("");
    setDate(null);
    setTime(null);
    setDuration(null);
    setProjectId(null);
    setRecurrence("none");
    setPriority(0);
    setReminderAt(null);
    setProjectQuery("");
    setDateQuery("");
    setShowTimePicker(false);
    setTitleTouched(false);
    setAiProjectSuggestion(null);
    setNlpPreview(null);
    setSlashOpen(false);
    setSlashQuery("");
    setSlashIdx(0);
    if (nlpTimeoutRef.current) clearTimeout(nlpTimeoutRef.current);
  };

  // ── Slash command handling ────────────────────────────────
  const SLASH_COMMANDS = useMemo(
    () => [
      { key: "today", label: "/today", hint: "Due today", icon: <CalendarDays className="h-3.5 w-3.5" /> },
      { key: "tomorrow", label: "/tomorrow", hint: "Due tomorrow", icon: <CalendarDays className="h-3.5 w-3.5" /> },
      { key: "next-week", label: "/next-week", hint: "Due next Monday", icon: <CalendarDays className="h-3.5 w-3.5" /> },
      { key: "p1", label: "/p1", hint: "Priority high", aliases: ["high"], icon: <Flag className="h-3.5 w-3.5" /> },
      { key: "p2", label: "/p2", hint: "Priority medium", aliases: ["medium"], icon: <Flag className="h-3.5 w-3.5" /> },
      { key: "p3", label: "/p3", hint: "Priority low", aliases: ["low"], icon: <Flag className="h-3.5 w-3.5" /> },
      { key: "project", label: "/project", hint: "Set project", icon: <Hash className="h-3.5 w-3.5" /> },
      { key: "assignee", label: "/assignee", hint: "Assign to a member", icon: <User2 className="h-3.5 w-3.5" /> },
      { key: "remind", label: "/remind", hint: "Set a reminder (e.g. tomorrow, 9am)", icon: <Bell className="h-3.5 w-3.5" /> },
    ],
    []
  );
  const filteredSlash = useMemo(() => {
    const q = slashQuery.toLowerCase();
    return SLASH_COMMANDS.filter((c) => c.key.startsWith(q) || (c.aliases ?? []).some((a) => a.startsWith(q)));
  }, [slashQuery, SLASH_COMMANDS]);

  // Detect slash token at cursor (last `/word` not preceded by non-space)
  const detectSlash = (value: string, caret: number) => {
    const before = value.slice(0, caret);
    const m = before.match(/(?:^|\s)(\/[\w-]*)$/);
    if (!m) return null;
    return { token: m[1], query: m[1].slice(1) };
  };

  const applySlashCommand = (cmdKey: string) => {
    const input = inputRef.current;
    const caret = input?.selectionStart ?? val.length;
    const before = val.slice(0, caret);
    const after = val.slice(caret);
    // Remove the partial /token before caret
    const trimmedBefore = before.replace(/(^|\s)\/[\w-]*$/, (m, p1) => p1 ?? "");
    let nextVal = trimmedBefore + after;

    if (cmdKey === "today") setDate(new Date());
    else if (cmdKey === "tomorrow") setDate(addDays(new Date(), 1));
    else if (cmdKey === "next-week") setDate(nextMonday(new Date()));
    else if (cmdKey === "p1") setPriority(3);
    else if (cmdKey === "p2") setPriority(2);
    else if (cmdKey === "p3") setPriority(1);
    else if (cmdKey === "project" || cmdKey === "assignee" || cmdKey === "remind") {
      // Insert literal so user can type the argument inline
      const sep = trimmedBefore.length === 0 || /\s$/.test(trimmedBefore) ? "" : " ";
      nextVal = trimmedBefore + sep + `/${cmdKey} ` + after;
    }

    setVal(nextVal);
    setSlashOpen(false);
    setSlashQuery("");
    setSlashIdx(0);
    requestAnimationFrame(() => input?.focus());
  };


  // Close editor on click outside (but not on popover portals)
  const handleClickOutside = useCallback((e: MouseEvent) => {
    if (!expanded) return;
    const target = e.target as Node;
    // Keep open if click is inside wrapper (card + buttons)
    if (wrapperRef.current?.contains(target)) return;
    // Keep open if click is inside a radix popover portal
    const popoverEl = (target as Element).closest?.("[data-radix-popper-content-wrapper]");
    if (popoverEl) return;
    // Close everything
    setFocus(false);
    reset();
  }, [expanded]);

  useEffect(() => {
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [handleClickOutside]);

  const submit = async (openDetail = false) => {
    setTitleTouched(true);
    let raw = val.trim();
    if (!raw || submitting) return;

    // ── Parse slash commands embedded in the title ──
    let cmdDate: Date | null = null;
    let cmdPriority: number | null = null;
    let cmdProjectName: string | null = null;
    let cmdReminder: Date | null = null;

    // /project NAME (capture until next slash command or end)
    const projMatch = raw.match(/(^|\s)\/project\s+([^/]+?)(?=\s\/|$)/i);
    if (projMatch) {
      cmdProjectName = projMatch[2].trim();
      raw = raw.replace(projMatch[0], (projMatch[1] ?? "")).trim();
    }
    // /assignee NAME — solo workspace: consume + warn (no team support yet)
    const assigneeMatch = raw.match(/(^|\s)\/assignee\s+([^/]+?)(?=\s\/|$)/i);
    if (assigneeMatch) {
      toast.message("Assignees coming soon", { description: "Single-user workspace for now." });
      raw = raw.replace(assigneeMatch[0], (assigneeMatch[1] ?? "")).trim();
    }
    // /remind <text> — parse "today", "tomorrow", "9am", "14:30"
    const remindMatch = raw.match(/(^|\s)\/remind\s+([^/]+?)(?=\s\/|$)/i);
    if (remindMatch) {
      const arg = remindMatch[2].trim().toLowerCase();
      const base = new Date();
      const r = new Date(base);
      if (arg === "today") { r.setHours(r.getHours() + 1, 0, 0, 0); cmdReminder = r; }
      else if (arg === "tomorrow") { r.setDate(r.getDate() + 1); r.setHours(9, 0, 0, 0); cmdReminder = r; }
      else {
        const tm = arg.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
        if (tm) {
          let h = parseInt(tm[1]); const m = tm[2] ? parseInt(tm[2]) : 0;
          if (tm[3] === "pm" && h < 12) h += 12;
          if (tm[3] === "am" && h === 12) h = 0;
          r.setHours(h, m, 0, 0);
          if (r <= base) r.setDate(r.getDate() + 1);
          cmdReminder = r;
        }
      }
      raw = raw.replace(remindMatch[0], (remindMatch[1] ?? "")).trim();
    }
    // /today /tomorrow /next-week
    if (/(^|\s)\/today\b/i.test(raw)) { cmdDate = new Date(); raw = raw.replace(/(^|\s)\/today\b/gi, " ").trim(); }
    if (/(^|\s)\/tomorrow\b/i.test(raw)) { cmdDate = addDays(new Date(), 1); raw = raw.replace(/(^|\s)\/tomorrow\b/gi, " ").trim(); }
    if (/(^|\s)\/next-week\b/i.test(raw)) { cmdDate = nextMonday(new Date()); raw = raw.replace(/(^|\s)\/next-week\b/gi, " ").trim(); }
    // /p1|/p2|/p3 + /high|/medium|/low
    const pMatch = raw.match(/(^|\s)\/p([123])\b/i);
    if (pMatch) {
      const lvl = parseInt(pMatch[2]);
      cmdPriority = lvl === 1 ? 3 : lvl === 2 ? 2 : 1;
      raw = raw.replace(/(^|\s)\/p[123]\b/gi, " ").trim();
    }
    if (/(^|\s)\/high\b/i.test(raw)) { cmdPriority = 3; raw = raw.replace(/(^|\s)\/high\b/gi, " ").trim(); }
    if (/(^|\s)\/medium\b/i.test(raw)) { cmdPriority = 2; raw = raw.replace(/(^|\s)\/medium\b/gi, " ").trim(); }
    if (/(^|\s)\/low\b/i.test(raw)) { cmdPriority = 1; raw = raw.replace(/(^|\s)\/low\b/gi, " ").trim(); }
    raw = raw.replace(/\s+/g, " ").trim();
    if (!raw || raw.length < 2) return;
    if (raw === lastSubmitted.current) return;
    lastSubmitted.current = raw;

    setSubmitting(true);
    let taskId: string | null | undefined = null;
    try {
      // Resolve /project name → projectId (find existing or create)
      let resolvedProjectId: string | null = projectId ?? aiProjectSuggestion?.id ?? null;
      if (cmdProjectName) {
        const existing = projects.find(
          (p) => p.name.toLowerCase() === cmdProjectName!.toLowerCase()
        );
        if (existing) {
          resolvedProjectId = existing.id;
        } else {
          const res = await createProject(cmdProjectName);
          if (res?.data?.id) resolvedProjectId = res.data.id;
        }
      }

      const parsed = parseNaturalTask(raw);
      const finalTitle = parsed.title || raw;
      const finalDate = date ?? cmdDate ?? parsed.date ?? null;
      const finalTime = time ?? parsed.time ?? null;
      const finalDuration = duration ?? parsed.duration ?? null;
      const finalPriority = cmdPriority ?? (priority || undefined);
      const finalReminder = reminderAt ?? cmdReminder ?? null;

      const extras: Record<string, any> = {
        date: finalDate,
        time: finalTime,
        duration: finalDuration,
        projectId: resolvedProjectId,
        recurrence: recurrence !== "none" ? recurrence : undefined,
        priority: finalPriority,
        reminderAt: finalReminder,
      };
      taskId = (await onAdd(finalTitle, extras)) as string | null | undefined;
    } catch (err) {
      toast.error("Failed to create task", {
        description: err instanceof Error ? err.message : "An unexpected error occurred.",
      });
      setSubmitting(false);
      return;
    }
    setSubmitting(false);
    if (!taskId) {
      toast.error("Failed to create task", { description: "No task ID returned." });
      return;
    }
    toast.success("Task created", { description: `"${raw}" added successfully.` });
    reset();
    setAiProjectSuggestion(null);
    setNlpPreview(null);
    // Open task detail only when explicitly requested (e.g. detailed "+" button click)
    if (openDetail && onTaskCreated) {
      const rect = containerRef.current?.getBoundingClientRect() ?? new DOMRect();
      onTaskCreated(taskId, rect);
    }
  };

  const handleDateQueryKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      const parsed = tryParseInput(dateQuery);
      if (parsed) {
        if (parsed.date) setDate(parsed.date);
        if (parsed.time) setTime(parsed.time);
        setDateQuery("");
        if (!parsed.time) setOpenDate(false);
      }
    }
  };

  return (
    <div ref={wrapperRef}>
      <div
        ref={containerRef}
        className={cn(
          "group/addtask rounded-md border bg-muted/40 hover:bg-card/80 hover:border-primary/30 hover:shadow-[0_0_8px_-2px_hsl(var(--primary)/0.15)] focus-within:bg-card focus-within:ring-1 transition-all duration-200",
          titleError ? "border-destructive focus-within:ring-destructive/30" : "border-border focus-within:ring-primary/20"
        )}
        onBlur={(e) => {
          if (containerRef.current?.contains(e.relatedTarget as Node)) return;
          if (anyPopoverOpen) return;
          setFocus(false);
        }}
      >
      <div className={cn("flex items-center gap-2 min-w-0", expanded ? "flex-wrap px-3 py-2" : "flex-nowrap px-2.5 py-1.5")}>
        <button
          type="button"
          onClick={() => {
            const t = val.trim();
            if (t) { submit(true); } else {
              inputRef.current?.focus();
            }
          }}
          className="shrink-0 h-4 w-4 rounded-[4px] border border-muted-foreground/50 flex items-center justify-center cursor-pointer hover:text-foreground text-muted-foreground transition-colors"
          aria-label="Add task with details"
          title="Create with details (opens modal)"
        >
          <Plus className="h-2.5 w-2.5" strokeWidth={2.5} />
        </button>
        <div className="relative flex-1 min-w-[140px]">
        <input
          ref={inputRef}
          data-add-task-input
          data-tour="add-task"
          value={val}
          onChange={(e) => {
            const v = e.target.value;
            setVal(v);
            if (v.trim()) setTitleTouched(false);

            // Slash menu detection
            const caret = e.target.selectionStart ?? v.length;
            const detected = detectSlash(v, caret);
            if (detected) {
              setSlashOpen(true);
              setSlashQuery(detected.query);
              setSlashIdx(0);
            } else {
              setSlashOpen(false);
              setSlashQuery("");
            }

            // Debounced NLP preview
            if (nlpTimeoutRef.current) clearTimeout(nlpTimeoutRef.current);
            nlpTimeoutRef.current = setTimeout(() => {
              if (v.trim().length >= 3) {
                const parsed = parseNaturalTask(v);
                const parts: string[] = [];
                if (parsed.date) parts.push(`📅 ${format(parsed.date, "MMM d")}`);
                if (parsed.time) parts.push(`🕐 ${parsed.time}`);
                if (parsed.priority) parts.push(`⚡ P${parsed.priority}`);
                if (parsed.duration) parts.push(`⏱ ${parsed.duration}m`);
                setNlpPreview(parts.length > 0 ? parts.join("  ") : null);
              } else {
                setNlpPreview(null);
              }
            }, 300);
          }}
          onFocus={() => setFocus(true)}
          onBlur={() => {}}
          onKeyDown={(e) => {
            if (slashOpen && filteredSlash.length > 0) {
              if (e.key === "ArrowDown") { e.preventDefault(); setSlashIdx((i) => (i + 1) % filteredSlash.length); return; }
              if (e.key === "ArrowUp") { e.preventDefault(); setSlashIdx((i) => (i - 1 + filteredSlash.length) % filteredSlash.length); return; }
              if (e.key === "Enter" || e.key === "Tab") {
                e.preventDefault();
                applySlashCommand(filteredSlash[slashIdx].key);
                return;
              }
              if (e.key === "Escape") { e.preventDefault(); setSlashOpen(false); return; }
            }
            if (e.key === "Enter") { e.preventDefault(); submit(false); }
            if (e.key === "Escape") reset();
          }}
          placeholder="Task title"
          className="w-full min-w-0 bg-transparent outline-none text-sm font-medium leading-[18px] placeholder:text-muted-foreground text-ellipsis"
        />
        {slashOpen && filteredSlash.length > 0 && (
          <div className="absolute left-0 top-full mt-1 z-50 w-72 rounded-md border border-border bg-popover shadow-md p-1">
            {filteredSlash.map((c, idx) => (
              <button
                key={c.key}
                type="button"
                onMouseDown={(e) => { e.preventDefault(); applySlashCommand(c.key); }}
                onMouseEnter={() => setSlashIdx(idx)}
                className={cn(
                  "w-full flex items-center gap-2 px-2 py-1.5 rounded-sm text-sm text-left",
                  idx === slashIdx ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/60"
                )}
              >
                <span className="text-muted-foreground/80">{c.icon}</span>
                <span className="font-mono text-xs text-primary">{c.label}</span>
                <span className="text-xs text-muted-foreground/80 ml-auto truncate">{c.hint}</span>
              </button>
            ))}
          </div>
        )}
        </div>

        {/* Quick chips — Today / Priority / Project (always visible) */}
        <TooltipProvider delayDuration={200}>
        <div className="hidden sm:flex items-center gap-1.5 shrink-0">

          {/* Today chip */}
          <Popover open={openDate} onOpenChange={(open) => { setOpenDate(open); if (!open) { setDateQuery(""); setShowTimePicker(false); } }}>
            <Tooltip>
              <TooltipTrigger asChild>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md border text-[12px] transition-colors",
                      expanded ? "h-[26px] px-2.5" : "h-7 w-7 justify-center px-0",
                      date
                        ? "border-[#2f5fe0] text-[#2f5fe0] bg-[#f8faff]"
                        : "border-[#e5e7eb] text-[#6b7280] hover:border-[#2f5fe0] hover:text-[#2f5fe0] hover:bg-[#f8faff] dark:border-border dark:text-muted-foreground dark:hover:bg-muted/40"
                    )}
                    aria-label="Set due date"
                  >
                    <CalendarDays className="h-3 w-3" />
                    {expanded && <span>{date ? format(date, "MMM d") : "Today"}</span>}
                  </button>
                </PopoverTrigger>
              </TooltipTrigger>
              {!expanded && <TooltipContent side="bottom">{date ? format(date, "MMM d") : "Set due date"}</TooltipContent>}
            </Tooltip>

            <PopoverContent className="w-[280px] p-0" align="end">
              <div className="p-2 border-b border-border">
                <input
                  autoFocus
                  value={dateQuery}
                  onChange={(e) => setDateQuery(e.target.value)}
                  onKeyDown={handleDateQueryKeyDown}
                  placeholder="Type date and time or Time Slot"
                  className="w-full bg-transparent outline-none text-sm placeholder:text-muted-foreground px-2 py-1.5"
                />
              </div>
              <div className="p-1">
                {datePresets.map((p) => (
                  <button
                    key={p.label}
                    onClick={() => { setDate(p.date); setOpenDate(false); setDateQuery(""); }}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm hover:bg-muted text-left"
                  >
                    <CalendarDays className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="flex-1">{p.label}</span>
                    <span className="text-xs text-muted-foreground">{p.hint}</span>
                  </button>
                ))}
              </div>
              <div className="border-t border-border">
                <Calendar
                  mode="single"
                  selected={date ?? undefined}
                  onSelect={(d) => { if (d) { setDate(d); setOpenDate(false); setDateQuery(""); } }}
                  initialFocus={false}
                  className="p-3 pointer-events-auto"
                />
              </div>
              <div className="border-t border-border">
                {!showTimePicker ? (
                  <button
                    onClick={() => { setShowTimePicker(true); }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                  >
                    <Clock className="h-3.5 w-3.5" />
                    <span>{time ?? "Add time"}</span>
                  </button>
                ) : (
                  <div ref={timeListRef} className="max-h-48 overflow-y-auto p-1">
                    {TIME_SLOTS.map((slot) => (
                      <button
                        key={slot}
                        onClick={() => { setTime(slot); setShowTimePicker(false); }}
                        className={cn(
                          "w-full flex items-center px-3 py-1.5 rounded-md text-sm hover:bg-muted text-left tabular-nums",
                          time === slot && "bg-muted text-primary font-medium"
                        )}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </PopoverContent>
          </Popover>

          {/* Priority chip */}
          <Popover>
            <Tooltip>
              <TooltipTrigger asChild>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md border text-[12px] transition-colors",
                      expanded ? "h-[26px] px-2.5" : "h-7 w-7 justify-center px-0",
                      priority > 0
                        ? "border-[#2f5fe0] text-[#2f5fe0] bg-[#f8faff]"
                        : "border-[#e5e7eb] text-[#6b7280] hover:border-[#2f5fe0] hover:text-[#2f5fe0] hover:bg-[#f8faff] dark:border-border dark:text-muted-foreground dark:hover:bg-muted/40"
                    )}
                    aria-label="Set priority"
                  >
                    <Flag className="h-3 w-3" />
                    {expanded && <span>{priority === 3 ? "High" : priority === 2 ? "Medium" : priority === 1 ? "Low" : "Priority"}</span>}
                  </button>
                </PopoverTrigger>
              </TooltipTrigger>
              {!expanded && <TooltipContent side="bottom">{priority > 0 ? `Priority: ${priority === 3 ? "High" : priority === 2 ? "Medium" : "Low"}` : "Set priority"}</TooltipContent>}
            </Tooltip>

            <PopoverContent className="w-44 p-1" align="end">
              {[
                { v: 3, label: "High",   color: "#ef4444" },
                { v: 2, label: "Medium", color: "#f59e0b" },
                { v: 1, label: "Low",    color: "#10b981" },
                { v: 0, label: "None",   color: "#9ca3af" },
              ].map((opt) => (
                <button
                  key={opt.v}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setPriority(opt.v)}
                  className={cn(
                    "w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm hover:bg-muted text-left",
                    priority === opt.v && "bg-muted"
                  )}
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: opt.color }} />
                  <span className="flex-1">{opt.label}</span>
                  {priority === opt.v && <Check className="h-3.5 w-3.5 text-primary" />}
                </button>
              ))}
            </PopoverContent>
          </Popover>

          {/* Project chip */}
          <Popover open={openProj} onOpenChange={setOpenProj}>
            <Tooltip>
              <TooltipTrigger asChild>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md border text-[12px] transition-colors",
                      expanded ? "h-[26px] px-2.5 max-w-[140px]" : "h-7 w-7 justify-center px-0",
                      projectId
                        ? "border-[#2f5fe0] text-[#2f5fe0] bg-[#f8faff]"
                        : "border-[#e5e7eb] text-[#6b7280] hover:border-[#2f5fe0] hover:text-[#2f5fe0] hover:bg-[#f8faff] dark:border-border dark:text-muted-foreground dark:hover:bg-muted/40"
                    )}
                    aria-label="Set project"
                  >
                    <Folder className="h-3 w-3" />
                    {expanded && <span className="truncate">{selectedProject ? selectedProject.name : "Project"}</span>}
                  </button>
                </PopoverTrigger>
              </TooltipTrigger>
              {!expanded && <TooltipContent side="bottom">{selectedProject ? selectedProject.name : "Set project"}</TooltipContent>}
            </Tooltip>

            <PopoverContent className="w-64 p-1" align="end">
              <input
                autoFocus
                value={projectQuery}
                onChange={(e) => setProjectQuery(e.target.value)}
                onKeyDown={async (e) => {
                  if (e.key === "Enter" && projectQuery.trim() && !exactMatch) {
                    await createProject(projectQuery.trim());
                    setProjectQuery("");
                  }
                }}
                placeholder="Type project name"
                className="w-full bg-transparent outline-none text-sm placeholder:text-muted-foreground px-2 py-1.5 border-b border-border mb-1"
              />
              <div className="max-h-56 overflow-y-auto">
                {filteredProjects.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => { setProjectId(p.id); setOpenProj(false); }}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm hover:bg-muted text-left"
                  >
                    {p.icon === "folder" ? <FolderInitial name={p.name} /> : <Folder className="h-3.5 w-3.5 text-muted-foreground" strokeWidth={2} />}
                    <span className="flex-1 truncate">{p.name}</span>
                    {projectId === p.id && <Check className="h-3.5 w-3.5 text-primary" />}
                  </button>
                ))}
                {projectQuery.trim() && !exactMatch && (
                  <button
                    onClick={async () => { await createProject(projectQuery.trim()); setProjectQuery(""); }}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm hover:bg-muted text-left text-primary"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Create "{projectQuery.trim()}"
                  </button>
                )}
                {projects.length === 0 && !projectQuery && (
                  <div className="px-2 py-3 text-xs text-muted-foreground text-center">
                    No projects yet — type to create one.
                  </div>
                )}
              </div>
            </PopoverContent>
          </Popover>
        </div>
        </TooltipProvider>


        {/* ? Help — only when expanded */}
        {expanded && (
          <TooltipProvider delayDuration={150}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(e) => e.preventDefault()}
                  className="shrink-0 h-5 w-5 rounded-[5px] flex items-center justify-center text-muted-foreground/70 hover:bg-muted hover:text-foreground"
                  aria-label="Slash commands help"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom" align="end" className="max-w-[260px] p-2">
                <p className="text-[11px] font-semibold mb-1.5">Slash commands</p>
                <ul className="space-y-0.5 text-[11px]">
                  {SLASH_COMMANDS.map((c) => (
                    <li key={c.key} className="flex items-center gap-2">
                      <span className="font-mono text-primary">{c.label}</span>
                      <span className="text-muted-foreground">{c.hint}</span>
                    </li>
                  ))}
                </ul>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
      </div>


      {/* NLP preview */}
      {nlpPreview && expanded && (
        <div className="flex items-center gap-1.5 px-3 pb-1">
          <Sparkles className="h-3 w-3 text-primary shrink-0" />
          <span className="text-[10px] text-primary/80">{nlpPreview}</span>
        </div>
      )}

      {/* AI project suggestion */}
      {aiProjectSuggestion && !projectId && expanded && (
        <div className="flex items-center gap-1.5 px-3 pb-1">
          <Sparkles className="h-3 w-3 text-primary shrink-0" />
          <button
            onClick={() => setProjectId(aiProjectSuggestion.id)}
            className="text-[10px] text-primary/80 hover:text-primary transition-colors"
          >
            Assign to <span className="font-medium">{aiProjectSuggestion.name}</span>?
          </button>
          <button
            onClick={() => setAiProjectSuggestion(null)}
            className="text-[10px] text-muted-foreground hover:text-foreground ml-1"
          >
            ✕
          </button>
        </div>
      )}

      {(date || time || duration || selectedProject || recurrence !== "none" || priority > 0 || reminderAt) && (
        <div className="flex items-center gap-1.5 px-3 pb-2 flex-wrap">
          {priority > 0 && (
            <button
              onClick={() => setPriority(0)}
              className={cn(
                "inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded hover:opacity-80",
                priority === 3 && "bg-red-500/15 text-red-600 dark:text-red-400",
                priority === 2 && "bg-amber-500/15 text-amber-600 dark:text-amber-400",
                priority === 1 && "bg-blue-500/15 text-blue-600 dark:text-blue-400"
              )}
            >
              <Flag className="h-3 w-3" />
              {priority === 3 ? "High" : priority === 2 ? "Medium" : "Low"}
            </button>
          )}
          {reminderAt && (
            <button
              onClick={() => setReminderAt(null)}
              className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-600 dark:text-violet-400 hover:opacity-80"
            >
              <Bell className="h-3 w-3" />
              {format(reminderAt, "MMM d, HH:mm")}
            </button>
          )}
          {date && (
            <button
              onClick={() => setDate(null)}
              className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded bg-orange-500/15 text-orange-600 dark:text-orange-400 hover:opacity-80"
            >
              <CalendarDays className="h-3 w-3" />
              {format(date, "MMM d")}
            </button>
          )}
          {time && (
            <button
              onClick={() => setTime(null)}
              className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded bg-primary-soft text-accent-foreground hover:opacity-80"
            >
              <Clock className="h-3 w-3" />
              {time}
            </button>
          )}
          {duration && (
            <button
              onClick={() => setDuration(null)}
              className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded bg-primary-soft text-accent-foreground hover:opacity-80"
            >
              <Hourglass className="h-3 w-3" />
              {duration < 60 ? `${duration}m` : `${duration / 60}h`}
            </button>
          )}
          {recurrence !== "none" && (
            <button
              onClick={() => setRecurrence("none")}
              className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded bg-primary-soft text-accent-foreground hover:opacity-80"
            >
              <Repeat className="h-3 w-3" />
              {recurrence === "daily" ? "Daily" : recurrence === "weekly" ? "Weekly" : "Monthly"}
            </button>
          )}
          {selectedProject && (
            <button
              onClick={() => setProjectId(null)}
              className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded bg-primary-soft text-accent-foreground hover:opacity-80"
            >
              {selectedProject.icon === "folder" ? <FolderInitial name={selectedProject.name} /> : <Folder className="h-3 w-3" strokeWidth={2} />}
              {selectedProject.name}
            </button>
          )}
        </div>
      )}

      </div>

      {titleError && expanded && (
        <p className="text-[11px] text-destructive mt-1 px-1">{titleError}</p>
      )}

      {/* Cancel / Create buttons – outside the card, below it */}
      {expanded && (
        <div className="flex justify-end gap-1.5 mt-1.5">
          <button
            type="button"
            onClick={reset}
            className="px-3 py-1 rounded-md bg-muted text-muted-foreground text-xs font-medium hover:bg-muted/80 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => submit()}
            disabled={!val.trim() || val.trim().length < 2 || submitting}
            className="px-3 py-1 rounded-md bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors inline-flex items-center gap-1"
          >
            {submitting && <Loader2 className="h-3 w-3 animate-spin" />}
            {submitting ? "Creating..." : "Create"}
          </button>
        </div>
      )}
    </div>
  );
}
