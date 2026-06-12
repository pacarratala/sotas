import { useState } from "react";
import { useProfile } from "@/hooks/useProfile";
import { useCurrentUserDisplay } from "@/hooks/useCurrentUserDisplay";
import { UserAvatar } from "./UserAvatar";
import { useSettings, AVATAR_SIZE_PX } from "@/hooks/useSettings";
import { Search, Diamond, Menu, ArrowLeft, PanelLeft, BarChart3, Link2, LogOut, Play, Square, Pause, SkipForward, Timer, UserCircle, Focus, Brain, Sparkles, ShieldCheck, KeyRound, MoreVertical, MessageSquarePlus, SlidersHorizontal, Plus, Command, SquareTerminal, Settings as SettingsIcon } from "lucide-react";
import { useWorkspace } from "@/hooks/useWorkspace";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { usePlan } from "@/hooks/usePlan";
import { ProBadge } from "./ProGate";

import { Dialog, DialogContent } from "@/components/ui/dialog";
import { GettingStartedChecklist } from "./GettingStartedChecklist";
import { useGettingStarted } from "@/hooks/useGettingStarted";
import { usePomodoro, type PomodoroPhase } from "@/hooks/usePomodoro";
import { useFocusMode } from "./FocusMode";


import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useNavBack } from "@/hooks/useNavHistory";

import { NetworkStatusIndicator } from "./NetworkStatusIndicator";
import { useTimer, formatDuration } from "@/hooks/useTimer";


import { useTasks } from "@/hooks/useTasks";
import { SyncIndicator } from "./SyncIndicator";
import logoUrl from "@/assets/sotas-logo.png";
import { supabase } from "@/integrations/supabase/client";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { WorkspaceFilter } from "./WorkspaceFilter";
import { FeedbackButton } from "./FeedbackButton";
import { NotificationsBell } from "./NotificationsBell";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";


const ROUTE_LABEL: Record<string, string> = {
  "/inbox": "Inbox",
  "/today": "Today",
  "/upcoming": "Upcoming",
  
};

export function TopBar({
  onOpenCommand,
  onOpenMobileSidebar,
  onToggleSidebar,
  sidebarCollapsed,
  onCreateTask,
}: {
  onOpenCommand: () => void;
  onOpenMobileSidebar?: () => void;
  onToggleSidebar?: () => void;
  sidebarCollapsed?: boolean;
  onCreateTask?: () => void;
}) {
  const { user } = useAuth();
  const { avatarSize } = useSettings();
  const { avatarSeed: profileSeed } = useProfile(user?.id);
  const { displayName: currentUserName } = useCurrentUserDisplay();
  const navigate = useNavigate();
  const { prev, goBack, canGoBack } = useNavBack();
  const prevLabel = prev ? ROUTE_LABEL[prev] ?? "Back" : "Back";
  const { focusMode, setFocusMode } = useFocusMode();
  const { visible: checklistVisible, completed: checklistDone, total: checklistTotal } = useGettingStarted();
  const { isAdmin } = useAdminAuth();
  const { isFree } = usePlan();
  const { workspace } = useWorkspace();
  const workspaceLabel = workspace === "all" ? "All" : workspace === "work" ? "Work" : "Personal";
  const [checklistOpen, setChecklistOpen] = useState(false);

  return (
    <header
      className="relative h-14 flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 border-b border-border bg-background shrink-0 safe-x w-full min-w-0 overflow-x-clip"

      style={{
        paddingTop: "env(safe-area-inset-top)",
        paddingRight: "max(0.5rem, env(safe-area-inset-right))",
        paddingLeft: "max(0.5rem, env(safe-area-inset-left))",
      }}
    >
      {/* Mobile/tablet: open sidebar drawer (44×44 touch target) */}
      {onOpenMobileSidebar && (
        <button
          onClick={onOpenMobileSidebar}
          className="lg:hidden h-11 w-11 -ml-1 rounded-md flex items-center justify-center text-muted-foreground hover:bg-muted shrink-0"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>
      )}

      {/* Desktop: Sotas logo */}
      <button
        onClick={(e) => {
          navigate("/inbox");
          (e.currentTarget as HTMLButtonElement).focus();
        }}
        className="hidden lg:flex h-8 w-8 items-center justify-center shrink-0 rounded-md hover:bg-muted hover:shadow-brand-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label="Go to Inbox"
      >
        <img
          src={logoUrl}
          alt="Sotas"
          className="h-6 w-6 object-contain transition-transform hover:scale-110"
        />
      </button>
      {onToggleSidebar && (
        <button
          onClick={onToggleSidebar}
          className="hidden lg:flex h-8 w-8 rounded-md items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground shrink-0"
          aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          <PanelLeft className="h-4 w-4" />
        </button>
      )}


      {/* Mobile back */}
      {canGoBack && (
        <button
          onClick={goBack}
          className="lg:hidden h-8 px-2 rounded-md flex items-center gap-1 text-muted-foreground hover:bg-muted hover:text-foreground shrink-0"
          aria-label={`Back to ${prevLabel}`}
          title={`Back to ${prevLabel}`}
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="text-xs font-medium truncate max-w-[80px]">{prevLabel}</span>
        </button>
      )}

      <div className="hidden sm:flex"><WorkspaceFilter /></div>

      {/* Mobile-only center: current workspace name, truncated */}
      <div className="sm:hidden flex-1 min-w-0 flex items-center justify-center px-2">
        <span className="text-sm font-medium text-foreground truncate max-w-full" title={workspaceLabel}>
          {workspaceLabel}
        </span>
      </div>

      {/* Center group: search field + Create + timer. Absolutely centered in the header on lg+, inline on sm-md. */}
      <div className="hidden sm:flex items-center gap-2 min-w-0 lg:absolute lg:left-1/2 lg:top-1/2 lg:-translate-x-1/2 lg:-translate-y-1/2 lg:z-10 px-2">


        <Tooltip>
          <TooltipTrigger asChild>
            <button
              data-tour="search"
              onClick={onOpenCommand}
              className="group flex items-center gap-2 h-8 w-[460px] max-w-full pl-3 pr-1.5 rounded-md border border-border bg-background hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors min-w-0 shrink"
              aria-label="Search tasks, notes, clients"
            >
              <Search className="h-4 w-4 text-muted-foreground shrink-0" />
              <span className="flex-1 text-left text-sm text-muted-foreground truncate">
                Search tasks, notes, clients…
              </span>
              <span
                className="inline-flex items-center justify-center h-6 w-6 rounded text-muted-foreground/70 group-hover:text-foreground transition-colors shrink-0"
                aria-hidden="true"
              >
                <SquareTerminal className="h-3.5 w-3.5" />
              </span>
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="text-xs">
            Search & run commands (⌘K / Ctrl K)
          </TooltipContent>
        </Tooltip>

        {/* Global "+ Create" — Jira-style primary blue button, attached to the search field */}
        {onCreateTask && (
          <button
            onClick={onCreateTask}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[3px] bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-medium shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors shrink-0"
            aria-label="Create task"
            title="Create task (Shift+T)"
          >
            <Plus className="h-4 w-4" strokeWidth={2.5} />
            <span>Create</span>
          </button>
        )}

        {/* Compact timer (start/stop a work session), immediately after Create */}
        <div data-tour="timer"><TopBarTimerIndicator /></div>
      </div>

      {/* Right action group: filters + feedback + sync + avatar (discreet, pinned right) */}
      <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0 ml-auto">
        {/* Mobile-only: Create as "+" icon */}
        {onCreateTask && (
          <button
            onClick={onCreateTask}
            className="sm:hidden h-11 w-11 rounded-[3px] flex items-center justify-center bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm shrink-0"
            aria-label="Create task"
            title="Create task"
          >
            <Plus className="h-5 w-5" strokeWidth={2.5} />
          </button>
        )}



        {/* Mobile-only: search/command icon (collapsed unified field) */}
        <button
          onClick={onOpenCommand}
          className="sm:hidden h-11 w-11 rounded-md flex items-center justify-center text-muted-foreground hover:bg-muted shrink-0"
          aria-label="Search & commands"
          title="Search & commands"
        >
          <Search className="h-5 w-5" />
        </button>

        {/* Notifications: always visible (mobile + desktop) */}
        <NotificationsBell />

        {/* Desktop/tablet: feedback icon + settings gear. Hidden on mobile (moved into kebab). */}
        <div className="hidden sm:flex items-center gap-1 sm:gap-1.5">
          <FeedbackButton />
          <button
            onClick={() => navigate("/settings")}
            className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            title="Settings"
            aria-label="Settings"
          >
            <SettingsIcon className="h-4 w-4" />
          </button>
        </div>


        {/* Mobile-only overflow kebab: Feedback + Settings */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              className="sm:hidden h-11 w-11 rounded-md flex items-center justify-center text-muted-foreground hover:bg-muted shrink-0"
              aria-label="More options"
              title="More"
            >
              <MoreVertical className="h-5 w-5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem onClick={() => window.dispatchEvent(new Event("sotas:open-feedback"))}>
              <MessageSquarePlus className="mr-2 h-4 w-4" />
              Send feedback
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => navigate("/settings")}>
              <SettingsIcon className="mr-2 h-4 w-4" />
              Settings
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>


        <div className="hidden sm:flex"><NetworkStatusIndicator /></div>
        <div className="hidden sm:flex"><SyncIndicator /></div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button data-tour="avatar" className="focus:outline-none focus:ring-2 focus:ring-primary/40 rounded-full">
               <UserAvatar seed={profileSeed ?? user?.email ?? "user"} displayName={currentUserName} size={AVATAR_SIZE_PX[avatarSize].topbar} />
             </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem onClick={() => setFocusMode(!focusMode)}>
              <Focus className={cn("mr-2 h-4 w-4", focusMode && "text-primary")} />
              {focusMode ? "Exit focus mode" : "Focus mode"}
              <span className="ml-auto text-[10px] text-muted-foreground">F</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {checklistVisible && (
              <DropdownMenuItem onClick={() => setChecklistOpen(true)}>
                <Sparkles className="mr-2 h-4 w-4 text-primary" />
                Getting started
                <span className="ml-auto text-[10px] tabular-nums text-muted-foreground">{checklistDone}/{checklistTotal}</span>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => navigate("/profile")}>
              <UserCircle className="mr-2 h-4 w-4" />
              Profile
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => navigate("/statistics")}>
              <BarChart3 className="mr-2 h-4 w-4" />
              Reporting
              {isFree && <ProBadge className="ml-auto" />}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => navigate("/connections")}>
              <Link2 className="mr-2 h-4 w-4" />
              Connections
              {isFree && <ProBadge className="ml-auto" />}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => navigate("/redeem")}>
              <KeyRound className="mr-2 h-4 w-4" />
              Have a Pro key?
            </DropdownMenuItem>
            {isAdmin && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate("/admin")}>
                  <ShieldCheck className="mr-2 h-4 w-4 text-primary" />
                  Admin panel
                </DropdownMenuItem>
              </>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => supabase.auth.signOut()} className="text-destructive focus:text-destructive">
              <LogOut className="mr-2 h-4 w-4" />
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Dialog open={checklistOpen} onOpenChange={setChecklistOpen}>
        <DialogContent className="p-0 max-w-sm">
          <GettingStartedChecklist onClose={() => setChecklistOpen(false)} />
        </DialogContent>
      </Dialog>
    </header>
  );
}

const PHASE_COLORS: Record<PomodoroPhase, string> = {
  focus: "text-primary",
  break: "text-emerald-500",
  long_break: "text-violet-500",
};
const PHASE_BG: Record<PomodoroPhase, string> = {
  focus: "bg-primary/10",
  break: "bg-emerald-500/10",
  long_break: "bg-violet-500/10",
};
const PHASE_LABELS: Record<PomodoroPhase, string> = {
  focus: "Focus",
  break: "Break",
  long_break: "Long Break",
};

function TopBarTimerIndicator() {
  const { activeEntry, elapsed, stop: stopSW, start: startSW } = useTimer();
  const pom = usePomodoro();
  const { user } = useAuth();
  const { tasks } = useTasks(user?.id ?? null);
  const isPom = pom.status !== "idle";
  const isSW = !!activeEntry;
  const isRunning = isPom || isSW;
  const [customMin, setCustomMin] = useState<string>("15");
  const [open, setOpen] = useState(false);
  const swTaskTitle = activeEntry?.task_id ? tasks.find((t) => t.id === activeEntry.task_id)?.title ?? null : null;
  const hoverTitle = isPom
    ? (pom.taskTitle ? `Pomodoro · ${pom.taskTitle}` : "Pomodoro")
    : isSW
      ? (swTaskTitle ? `Timer running on: ${swTaskTitle}` : "Stopwatch running")
      : "Start timer";

  const pad = (n: number) => n.toString().padStart(2, "0");

  // Compact label shown in the trigger button (only when running).
  const triggerLabel = isPom
    ? `${pad(Math.floor(pom.remaining / 60))}:${pad(pom.remaining % 60)}`
    : isSW
      ? formatDuration(elapsed)
      : "";

  /** Context label rendered next to the elapsed time. Truncated to ~40 chars. */
  const contextLabel = isPom
    ? (pom.taskTitle ?? "")
    : isSW
      ? (swTaskTitle ?? "Free session")
      : "";
  const truncatedContext = contextLabel.length > 40 ? contextLabel.slice(0, 39) + "…" : contextLabel;

  /** After 2h of continuous run, gently pulse the dot as a reminder. */
  const showLongRunPulse = isSW && elapsed >= 2 * 3600;

  const startCustom = () => {
    const m = Math.max(1, Math.min(180, parseInt(customMin, 10) || 0));
    if (!m) return;
    pom.updateSettings({ focusMinutes: m });
    pom.start();
    setOpen(false);
  };

  /** Stop the currently-running timer without opening the popover. */
  const stopRunning = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isPom) pom.stop();
    if (isSW) stopSW();
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {isRunning ? (
          <button
            className={cn(
              "hidden sm:flex items-center gap-2 h-8 pl-2 pr-1 rounded-md cursor-pointer transition-colors",
              "bg-primary/10 hover:bg-primary/15 text-primary",
            )}
            title={hoverTitle}
            aria-label={hoverTitle}
          >
            <span
              className={cn(
                "inline-block h-1.5 w-1.5 rounded-full bg-primary shrink-0",
                showLongRunPulse && "animate-pulse",
              )}
              aria-hidden="true"
            />
            <span className="text-xs font-mono tabular-nums font-semibold">
              {triggerLabel}
            </span>
            {isPom && (
              <span className="text-[10px] uppercase tracking-wide opacity-80">
                {PHASE_LABELS[pom.phase]}
              </span>
            )}
            {truncatedContext && (
              <span className="text-[11px] font-medium text-primary/80 max-w-[200px] truncate">
                · {truncatedContext}
              </span>
            )}
            <span
              role="button"
              tabIndex={0}
              onClick={stopRunning}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") stopRunning(e as any); }}
              className="ml-1 inline-flex items-center justify-center h-6 w-6 rounded text-primary/70 hover:text-destructive hover:bg-destructive/10 transition-colors"
              title="Stop timer"
              aria-label="Stop timer"
            >
              <Square className="h-3 w-3 fill-current" />
            </span>
          </button>
        ) : (
          <button
            className={cn(
              "hidden sm:inline-flex items-center justify-center h-8 w-8 rounded-md cursor-pointer transition-colors",
              "text-muted-foreground hover:text-foreground hover:bg-muted",
            )}
            title="Start timer"
            aria-label="Start timer"
          >
            <Play className="h-4 w-4 fill-current" />
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent side="bottom" align="center" sideOffset={8} className="w-60 p-2">
        {isRunning ? (
          <div className="space-y-1.5">
            <div className="px-3 py-2 rounded-lg bg-muted/40">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold">
                  {isPom ? PHASE_LABELS[pom.phase] : "Stopwatch"}
                </span>
                {isPom && (
                  <span className="text-[10px] text-muted-foreground tabular-nums">
                    {pom.session}/{pom.settings.sessionsBeforeLong}
                  </span>
                )}
              </div>
              <div className="font-mono tabular-nums text-lg font-semibold text-primary mt-0.5">
                {triggerLabel}
              </div>
            </div>
            <div className="flex items-center gap-1">
              {isPom && (
                <>
                  {pom.status === "running" ? (
                    <button
                      onClick={pom.pause}
                      className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium hover:bg-muted transition-colors"
                    >
                      <Pause className="h-3.5 w-3.5" /> Pause
                    </button>
                  ) : (
                    <button
                      onClick={pom.resume}
                      className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium hover:bg-muted transition-colors"
                    >
                      <Play className="h-3.5 w-3.5" /> Resume
                    </button>
                  )}
                  <button
                    onClick={pom.skip}
                    className="flex items-center justify-center px-3 py-2 rounded-lg text-xs font-medium hover:bg-muted transition-colors"
                    title="Skip"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
              <button
                onClick={() => {
                  if (isPom) pom.stop();
                  if (isSW) stopSW();
                  setOpen(false);
                }}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-destructive hover:bg-destructive/10 transition-colors"
              >
                <Square className="h-3.5 w-3.5 fill-current" /> Stop
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-0.5">
            <button
              onClick={() => { startSW(null); setOpen(false); }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm hover:bg-muted transition-colors cursor-pointer"
            >
              <Play className="h-4 w-4 text-primary" />
              <span className="font-medium">Stopwatch</span>
            </button>
            <button
              onClick={() => { pom.start(); setOpen(false); }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm hover:bg-muted transition-colors cursor-pointer"
            >
              <Brain className="h-4 w-4 text-primary" />
              <span className="font-medium">Pomodoro</span>
              <span className="ml-auto text-xs text-muted-foreground">{pom.settings.focusMinutes}m</span>
            </button>
            <div className="mt-1 px-3 py-2 rounded-lg hover:bg-muted/60 transition-colors">
              <div className="flex items-center gap-2.5">
                <Timer className="h-4 w-4 text-primary" />
                <span className="text-sm font-medium">Custom</span>
              </div>
              <div className="mt-2 flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={customMin}
                  onChange={(e) => setCustomMin(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") startCustom(); }}
                  className="flex-1 h-7 px-2 rounded-md border border-border bg-background text-xs tabular-nums focus:outline-none focus:ring-2 focus:ring-ring"
                  aria-label="Custom duration in minutes"
                />
                <span className="text-[11px] text-muted-foreground">min</span>
                <button
                  onClick={startCustom}
                  className="h-7 px-2.5 rounded-md bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors"
                >
                  Start
                </button>
              </div>
            </div>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
