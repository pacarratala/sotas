import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { CalendarDays, ListTodo, Inbox, Sun, Columns2 } from "lucide-react";
import { AppSidebar } from "./AppSidebar";
import { TopBar } from "./TopBar";
import { QuickCaptureRail } from "./QuickCaptureRail";
import { CommandPalette } from "@/components/command-bar/CommandPalette";
import { CalendarPane } from "./CalendarPane";
import { TaskDetailDrawer } from "./TaskDetailDrawer";
import { TaskDetailProvider, useTaskDetail } from "@/hooks/useTaskDetail";
import { TimerProvider } from "@/hooks/useTimer";
import { PomodoroProvider } from "@/hooks/usePomodoro";

import { TimerSwitchDialog } from "./TimerSwitchDialog";
import { KeyboardShortcutsModal } from "./KeyboardShortcutsModal";
import { ShortcutsOnboardingTip } from "./ShortcutsOnboardingTip";
import { SaveAsTemplateMount } from "@/components/templates/SaveAsTemplateDialog";
import { ScheduledTemplatesRunner } from "@/components/templates/ScheduledTemplatesRunner";
import { MoveToPickerMount } from "@/components/move-to-picker/MoveToPicker";


import { TourMount } from "@/components/onboarding/TourMount";
import { usePomodoro } from "@/hooks/usePomodoro";
import { FocusModeProvider, FocusModeOverlay } from "./FocusMode";
import { TaskCardProvider } from "./TaskCardContext";
import { ChecklistCountsProvider } from "@/components/task-checklist/ChecklistCountsContext";
import { useAuth } from "@/hooks/useAuth";
import { useTasks } from "@/hooks/useTasks";
import { useReminders } from "@/hooks/useReminders";
import { useAiUsageAlert } from "@/hooks/useAiUsageAlert";
import { useWorkspace } from "@/hooks/useWorkspace";
import { useHotkey } from "@/hooks/useHotkey";
import { useNavHistoryTracker } from "@/hooks/useNavHistory";
import { cn } from "@/lib/utils";
import { PriorityFilterProvider } from "@/hooks/usePriorityFilter";
import { ViewPrefsProvider } from "@/hooks/useViewPrefs";
import { WorkspaceProvider } from "@/hooks/useWorkspace";
import { PeekSelectionProvider } from "@/hooks/usePeekSelection";
import { useGlobalKeyboardInsetVar } from "@/hooks/useVisualViewport";


export function AppLayout({ children }: { children: ReactNode }) {
  return (
    <ViewPrefsProvider>
    <PriorityFilterProvider>
      <WorkspaceProvider>
        <PeekSelectionProvider>
          <TimerProvider>
            <PomodoroProvider>
              <TaskDetailProvider>
                <TaskCardProvider>
                  <ChecklistCountsProvider>
                    <FocusModeProvider>
                      <AppLayoutContent>{children}</AppLayoutContent>
                    </FocusModeProvider>
                  </ChecklistCountsProvider>
                </TaskCardProvider>
              </TaskDetailProvider>
            </PomodoroProvider>
          </TimerProvider>
        </PeekSelectionProvider>
      </WorkspaceProvider>
    </PriorityFilterProvider>
    </ViewPrefsProvider>
  );
}

function AppLayoutContent({ children }: { children: ReactNode }) {
  // Publish a global `--keyboard-inset` CSS var so overlays can lift above
  // the on-screen keyboard on mobile.
  useGlobalKeyboardInsetVar();
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try { return localStorage.getItem("sidebar_mode") === "compact"; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem("sidebar_mode", collapsed ? "compact" : "normal"); } catch { /* ignore */ }
  }, [collapsed]);
  const [sidebarWidth, setSidebarWidth] = useState(200);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  
  const [cmdOpen, setCmdOpen] = useState(false);
  const [taskListHidden, setTaskListHidden] = useState(false);
  // Mobile-only: which pane to display when both task list + calendar exist
  const [mobilePane, setMobilePane] = useState<"tasks" | "calendar">("tasks");
  const { user } = useAuth();
  const { tasks, createTask, updateTask } = useTasks(user?.id ?? null);
  useReminders(tasks, updateTask);
  useAiUsageAlert();
  const { workspace: workspaceFilter } = useWorkspace();
  const inboxCount = tasks.filter((t) => t.bucket === "inbox" && !t.completed && (workspaceFilter === "all" || t.workspace === workspaceFilter)).length;
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const showCalendar = !["/today", "/upcoming", "/inbox", "/statistics", "/archives", "/connections", "/project", "/notes", "/teams", "/clients", "/templates", "/settings", "/profile", "/assigned"].some((p) => pathname.startsWith(p));


  // Track nav between top-level lists for the mobile back button
  useNavHistoryTracker();

  // Close mobile sidebar on route change
  useEffect(() => {
    setMobileSidebarOpen(false);
  }, [pathname]);

  // Global shortcuts
  useHotkey("mod+k", () => setCmdOpen((o) => !o));
  useHotkey("c", () => {
    const title = prompt("New task in Inbox:");
    if (title?.trim()) createTask({ title: title.trim(), bucket: "inbox" });
  });
  useHotkey("i", () => window.dispatchEvent(new CustomEvent("sotas:quick-open", { detail: { mode: "inbox" } })));
  useHotkey("g", () => setCmdOpen(true));
  useHotkey("1", () => navigate("/inbox"));
  useHotkey("2", () => navigate("/today"));
  useHotkey("3", () => navigate("/upcoming"));
  useHotkey("4", () => navigate("/notes"));
  useHotkey("5", () => navigate("/archives"));

  useHotkey("[", () => setCollapsed((c) => !c));

  // D — open the date picker on the currently open task
  const { openTask, openTaskId } = useTaskDetail();
  useHotkey("d", () => {
    if (openTaskId) {
      window.dispatchEvent(new Event("sotas:open-schedule"));
    }
  }, [openTaskId]);

  // Cmd/Ctrl + Shift + M — open Move-to picker for the currently focused task
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || !e.shiftKey) return;
      if (e.key.toLowerCase() !== "m") return;
      if (!openTaskId) return;
      e.preventDefault();
      window.dispatchEvent(
        new CustomEvent("sotas:open-move-picker", { detail: { taskIds: [openTaskId] } }),
      );
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [openTaskId]);


  // Shift+P — start / stop a Pomodoro
  const pomodoro = usePomodoro();
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (!e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key !== "P") return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable) return;
      e.preventDefault();
      if (pomodoro.status === "idle") pomodoro.start();
      else pomodoro.stop();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [pomodoro]);

  // Shift+T — quick create task | Shift+N — quick create note (global)
  useEffect(() => {
    const handler = async (e: KeyboardEvent) => {
      if (!e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key;
      if (key !== "T" && key !== "N") return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable) return;
      e.preventDefault();

      if (key === "T") {
        const todayKey = new Date().toISOString().slice(0, 10);
        const ws = workspaceFilter !== "all" ? workspaceFilter : "personal";
        const bucket = pathname.startsWith("/today") || pathname.startsWith("/upcoming")
          ? "today"
          : "inbox";
        const id = await createTask({
          title: "New task",
          bucket,
          workspace: ws,
          ...(bucket === "today" ? { scheduled_date: todayKey } : {}),
        });
        if (id) setTimeout(() => openTask(id, new DOMRect(), { isNew: true }), 50);
      } else {
        // Shift+N → notes
        if (!pathname.startsWith("/notes")) {
          navigate("/notes");
          setTimeout(() => window.dispatchEvent(new Event("sotas:create-note")), 120);
        } else {
          window.dispatchEvent(new Event("sotas:create-note"));
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [pathname, workspaceFilter, createTask, openTask, navigate]);

  const createNewTask = useCallback(async () => {
    const ws = workspaceFilter !== "all" ? workspaceFilter : "personal";
    const todayKey = new Date().toISOString().slice(0, 10);
    const projectMatch = pathname.match(/^\/project\/([^/]+)/);
    const isToday = pathname.startsWith("/today") || pathname.startsWith("/upcoming");
    const id = await createTask({
      title: "New task",
      bucket: isToday ? "today" : "inbox",
      workspace: ws,
      ...(isToday ? { scheduled_date: todayKey } : {}),
      ...(projectMatch ? { project_id: projectMatch[1] } : {}),
    });
    if (id) setTimeout(() => openTask(id, new DOMRect(), { isNew: true }), 50);
  }, [workspaceFilter, pathname, createTask, openTask]);

  useEffect(() => {
    const handler = () => { void createNewTask(); };
    window.addEventListener("sotas:create-task", handler);
    return () => window.removeEventListener("sotas:create-task", handler);
  }, [createNewTask]);

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-background overflow-hidden">
      {/* Top bar spans the full width, sitting above the sidebar (Akiflow-style) */}
      <TopBar
        onOpenCommand={() => setCmdOpen(true)}
        onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
        onToggleSidebar={() => setCollapsed((c) => !c)}
        sidebarCollapsed={collapsed}
        onCreateTask={createNewTask}
      />

      <div className="flex-1 flex min-h-0">
        {/* Sidebar — hidden under lg, shown as drawer on mobile */}
        <div className="hidden lg:flex shrink-0">
          <AppSidebar
            collapsed={collapsed}
            onToggle={() => setCollapsed((c) => !c)}
            inboxCount={inboxCount}
            width={sidebarWidth}
            onWidthChange={setSidebarWidth}
          />
        </div>

        {/* Mobile sidebar drawer — slides in from left, closes on backdrop tap, swipe-left, or route change */}
        {mobileSidebarOpen && (
          <MobileSidebarDrawer
            onClose={() => setMobileSidebarOpen(false)}
            inboxCount={inboxCount}
          />
        )}

        <div className="flex-1 flex flex-col min-w-0">

        {/* Mobile pane toggle — only when calendar is available */}
        {showCalendar && (
          <div className="lg:hidden flex items-center justify-center gap-1 px-2 py-1.5 border-b border-border bg-background">
            <div className="inline-flex items-center rounded-md border border-border bg-muted/40 p-0.5">
              <button
                onClick={() => setMobilePane("tasks")}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1 rounded-[4px] text-xs transition-colors",
                  mobilePane === "tasks"
                    ? "bg-background text-foreground shadow-sm font-medium"
                    : "text-muted-foreground"
                )}
              >
                <ListTodo className="h-3.5 w-3.5" />
                Tasks
              </button>
              <button
                onClick={() => setMobilePane("calendar")}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1 rounded-[4px] text-xs transition-colors",
                  mobilePane === "calendar"
                    ? "bg-background text-foreground shadow-sm font-medium"
                    : "text-muted-foreground"
                )}
              >
                <CalendarDays className="h-3.5 w-3.5" />
                Calendar
              </button>
            </div>
          </div>
        )}

        <div
          className="flex-1 flex min-h-0"
          onClick={(e) => {
            // Click on empty space while viewing a project → deselect (go to inbox)
            if (pathname.startsWith("/project/") && e.target === e.currentTarget) {
              navigate("/inbox");
            }
          }}
        >
          {/* Task list column */}
          {(!showCalendar || !taskListHidden) && (
            <div
              className={cn(
                showCalendar
                  ? "w-full lg:w-[420px] lg:shrink-0 lg:border-r lg:border-border flex-col min-h-0"
                  : "flex-1 min-w-0 flex-col",
                showCalendar && mobilePane !== "tasks" ? "hidden lg:flex" : "flex"
              )}
            >
              <div key={pathname} className="flex flex-col flex-1 min-h-0 animate-route-in">
                {children}
              </div>
            </div>
          )}

          {/* Calendar column */}
          {showCalendar && (
            <main
              className={cn(
                "flex-1 min-w-0 flex-col",
                mobilePane !== "calendar" ? "hidden lg:flex" : "flex"
              )}
            >
              <CalendarPane
                days={3}
                taskListHidden={taskListHidden}
                onToggleTaskList={() => setTaskListHidden((h) => !h)}
              />
            </main>
          )}

          {/* Quick Capture rail — persistent right-side capture surface */}
          <QuickCaptureRail />


        </div>

        {/* Mobile bottom action bar — quick access to inbox panel */}
        <MobileBottomNav />

        </div>
      </div>
      <CommandPalette open={cmdOpen} onOpenChange={setCmdOpen} />
      <TaskDetailDrawer />
      <TimerSwitchDialog />
      <KeyboardShortcutsModal />
      <ShortcutsOnboardingTip />
      <TourMount />
      <FocusModeOverlay />
      <SaveAsTemplateMount />
      <ScheduledTemplatesRunner />
      <MoveToPickerMount />

    </div>

  );
}

/* ── Mobile bottom navigation ──────────────────────────────────────────
   Quick-access tabs visible on mobile only. NavLink fires on click, so
   tap-vs-scroll discrimination is browser-native. Active state uses the
   indigo brand accent + filled pill background. */
function MobileBottomNav() {
  const items = [
    { to: "/inbox", label: "Inbox", icon: Inbox },
    { to: "/today", label: "Today", icon: Sun },
    { to: "/upcoming", label: "Upcoming", icon: Columns2 },
  ];
  return (
    <div
      className="lg:hidden flex items-center justify-around border-t border-border bg-background px-2 py-1.5 shrink-0 safe-x"
      style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 0.375rem)" }}
    >
      {items.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            cn(
              "min-h-[44px] min-w-[64px] flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-md transition-colors",
              isActive
                ? "text-primary"
                : "text-muted-foreground hover:text-foreground",
            )
          }
        >
          {({ isActive }) => (
            <>
              <span
                className={cn(
                  "inline-flex h-7 w-10 items-center justify-center rounded-full transition-colors",
                  isActive && "bg-primary/10",
                )}
              >
                <Icon
                  className="h-[18px] w-[18px]"
                  strokeWidth={isActive ? 2.5 : 2}
                  fill={isActive ? "currentColor" : "none"}
                  fillOpacity={isActive ? 0.15 : 0}
                />
              </span>
              <span className={cn("text-[11px] leading-none", isActive && "font-semibold")}>
                {label}
              </span>
            </>
          )}
        </NavLink>
      ))}
    </div>
  );
}

/* ── Mobile sidebar drawer ─────────────────────────────────────────────
   Slides in from the left over a backdrop. Closes on backdrop tap,
   horizontal swipe-left, or route change. Vertical gestures are reserved
   for the inner scroll container. Body scroll is locked while open. */
function MobileSidebarDrawer({
  onClose,
  inboxCount,
}: {
  onClose: () => void;
  inboxCount: number;
}) {
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchStart.current = t ? { x: t.clientX, y: t.clientY } : null;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const s = touchStart.current;
    if (!s) return;
    const end = e.changedTouches[0];
    if (end) {
      const dx = end.clientX - s.x;
      const dy = end.clientY - s.y;
      // Only treat as close-swipe when horizontal motion dominates and
      // exceeds the threshold — otherwise it's a vertical scroll.
      if (dx < -60 && Math.abs(dx) > Math.abs(dy)) onClose();
    }
    touchStart.current = null;
  };

  // Lock background body scroll while the drawer is open.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  return (
    <div className="lg:hidden fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label="Navigation">
      <div
        className="absolute inset-0 bg-foreground/40 backdrop-blur-sm animate-in fade-in-0 duration-150"
        onClick={onClose}
        aria-hidden
      />
      <div
        className="relative z-10 h-[100dvh] max-w-[80vw] flex animate-in slide-in-from-left duration-200"
        style={{
          paddingLeft: "env(safe-area-inset-left)",
          touchAction: "pan-y",
          overscrollBehavior: "contain",
        }}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <AppSidebar collapsed={false} onToggle={onClose} inboxCount={inboxCount} />
      </div>
    </div>
  );
}

