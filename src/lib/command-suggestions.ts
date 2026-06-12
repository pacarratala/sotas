/**
 * Pure suggestion registry for the Command Bar.
 *
 * Given a context snapshot (current route, running timer, due schedules, open
 * task modal, …), `getSuggestions` returns a deterministic, ordered list of
 * contextual entries surfaced under the "SUGGESTED" section at the top of the
 * palette when the input is empty.
 *
 * Ordering priority (highest first), capped at 4:
 *   1. URGENT          — running timer, due scheduled templates
 *   2. CONTEXT (open task modal) — mark done / move / snooze
 *   3. CONTEXT (route) — cockpit / today / inbox / notes
 *   4. DEFAULT         — generic create-task / start-session
 *
 * URGENT items always appear if applicable, even if it pushes lower-priority
 * context items out of the cap.
 *
 * The function is intentionally side-effect free and UI-agnostic: handlers are
 * wired by the consumer (CommandPalette) using `action` + `payload`.
 */

export type SuggestionAction =
  // urgent
  | "stop-timer"
  | "apply-schedules"
  // open-task modal
  | "mark-task-done"
  | "move-task-to"
  | "snooze-task-tomorrow"
  // client cockpit
  | "create-task-in-client"
  | "start-timer-client"
  | "add-note-client"
  | "export-report-client"
  // today / inbox / notes
  | "open-overdue"
  | "open-inbox-task"
  | "new-note-in-project"
  // default
  | "create-task-inbox"
  | "start-free-session";

export type SuggestionIcon =
  | "plus"
  | "play"
  | "note"
  | "stop"
  | "layers"
  | "flag"
  | "check"
  | "folder-symlink"
  | "zzz"
  | "alert-triangle"
  | "checkbox"
  | "note-plus"
  | "file-export"
  | "template-plus";

export interface Suggestion {
  id: string;
  label: string;
  icon: SuggestionIcon;
  action: SuggestionAction;
  payload?: Record<string, unknown>;
}

export interface SuggestionContext {
  currentRoute: string;
  currentClientId?: string | null;
  currentClientName?: string | null;
  openTaskId?: string | null;
  openTaskTitle?: string | null;
  runningTimer?: { elapsedSeconds: number; contextLabel?: string } | null;
  dueSchedulesCount?: number;
  overdueTasks?: Array<{ id: string; title: string }>;
  firstInboxTask?: { id: string; title: string } | null;
  firstProjectInWorkspace?: { id: string; name: string } | null;
  currentWorkspaceId?: string | null;
}

/** Format seconds as a compact "XXh XXm" / "XXm" / "XXs" label. */
export function formatElapsed(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
}

const MAX_SUGGESTIONS = 4;

/** Truncate a title to N chars with an ellipsis. */
function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

export function getSuggestions(ctx: SuggestionContext): Suggestion[] {
  const urgent: Suggestion[] = [];
  const context: Suggestion[] = [];
  const defaults: Suggestion[] = [];

  // ----- 1. URGENT --------------------------------------------------------
  if (ctx.runningTimer) {
    const ctxLabel = ctx.runningTimer.contextLabel
      ? ` on ${ctx.runningTimer.contextLabel}`
      : "";
    urgent.push({
      id: "stop-timer",
      label: `Stop current timer (${formatElapsed(ctx.runningTimer.elapsedSeconds)}${ctxLabel})`,
      icon: "stop",
      action: "stop-timer",
    });
  }
  if (ctx.dueSchedulesCount && ctx.dueSchedulesCount > 0) {
    urgent.push({
      id: "apply-schedules",
      label: `Apply ${ctx.dueSchedulesCount} scheduled template${ctx.dueSchedulesCount > 1 ? "s" : ""} now`,
      icon: "template-plus",
      action: "apply-schedules",
      payload: { count: ctx.dueSchedulesCount },
    });
  }

  // ----- 2. CONTEXT — open task modal ------------------------------------
  if (ctx.openTaskId) {
    context.push({
      id: "mark-task-done",
      label: "Mark task as done",
      icon: "check",
      action: "mark-task-done",
      payload: { taskId: ctx.openTaskId },
    });
    context.push({
      id: "move-task-to",
      label: "Move task to…",
      icon: "folder-symlink",
      action: "move-task-to",
      payload: { taskId: ctx.openTaskId },
    });
    context.push({
      id: "snooze-task-tomorrow",
      label: "Snooze to tomorrow",
      icon: "zzz",
      action: "snooze-task-tomorrow",
      payload: { taskId: ctx.openTaskId },
    });
  }

  // ----- 3. CONTEXT — route ----------------------------------------------
  const isCockpit = /^\/clients\/[^/]+/.test(ctx.currentRoute);
  if (isCockpit && ctx.currentClientId && ctx.currentClientName) {
    context.push({
      id: "create-task-in-client",
      label: `Create task in ${ctx.currentClientName}…`,
      icon: "plus",
      action: "create-task-in-client",
      payload: { clientId: ctx.currentClientId, clientName: ctx.currentClientName },
    });
    if (!ctx.runningTimer) {
      context.push({
        id: "start-timer-client",
        label: `Start session on ${ctx.currentClientName}`,
        icon: "play",
        action: "start-timer-client",
        payload: { clientId: ctx.currentClientId },
      });
    }
    context.push({
      id: "add-note-client",
      label: `Add note to ${ctx.currentClientName}`,
      icon: "note",
      action: "add-note-client",
      payload: { clientId: ctx.currentClientId, clientName: ctx.currentClientName },
    });
    context.push({
      id: "export-report-client",
      label: `Export report for ${ctx.currentClientName}`,
      icon: "file-export",
      action: "export-report-client",
      payload: { clientId: ctx.currentClientId, clientName: ctx.currentClientName },
    });
  }

  const isToday = ctx.currentRoute === "/today" || ctx.currentRoute.startsWith("/today");
  if (isToday && ctx.overdueTasks && ctx.overdueTasks.length > 0) {
    const next = ctx.overdueTasks[0];
    context.push({
      id: "open-overdue",
      label: `Open next overdue task — ${truncate(next.title, 40)}`,
      icon: "alert-triangle",
      action: "open-overdue",
      payload: { taskId: next.id },
    });
  }

  const isInbox = ctx.currentRoute === "/inbox" || ctx.currentRoute.startsWith("/inbox");
  if (isInbox && ctx.firstInboxTask) {
    context.push({
      id: "open-inbox-task",
      label: `Open: ${truncate(ctx.firstInboxTask.title, 40)}`,
      icon: "checkbox",
      action: "open-inbox-task",
      payload: { taskId: ctx.firstInboxTask.id },
    });
  }

  const isNotes = ctx.currentRoute === "/notes" || ctx.currentRoute.startsWith("/notes");
  if (isNotes && ctx.firstProjectInWorkspace) {
    context.push({
      id: "new-note-in-project",
      label: `New note in ${ctx.firstProjectInWorkspace.name}`,
      icon: "note-plus",
      action: "new-note-in-project",
      payload: {
        projectId: ctx.firstProjectInWorkspace.id,
        projectName: ctx.firstProjectInWorkspace.name,
      },
    });
  }

  // ----- 4. DEFAULTS — only when nothing context-specific surfaced -------
  if (context.length === 0 && urgent.length === 0) {
    defaults.push({
      id: "create-task-inbox",
      label: "Create task in Inbox…",
      icon: "plus",
      action: "create-task-inbox",
    });
    if (!ctx.runningTimer) {
      defaults.push({
        id: "start-free-session",
        label: "Start a free session",
        icon: "play",
        action: "start-free-session",
      });
    }
  }

  // URGENT always shown; remainder filled in order by context, then defaults.
  const merged = [...urgent, ...context, ...defaults];
  const seen = new Set<string>();
  const deduped = merged.filter((s) => (seen.has(s.id) ? false : (seen.add(s.id), true)));
  return deduped.slice(0, MAX_SUGGESTIONS);
}

/**
 * IDs of ACTIONS / QUICK ACTIONS that overlap with the currently surfaced
 * SUGGESTED entries. The palette uses this to hide duplicates lower down
 * (SUGGESTED wins, per spec).
 */
export function actionIdsHiddenBy(suggestions: Suggestion[]): Set<string> {
  const out = new Set<string>();
  for (const s of suggestions) {
    if (s.action === "start-free-session" || s.action === "start-timer-client") {
      out.add("timer.start");
    }
    if (s.action === "stop-timer") {
      out.add("timer.stop");
    }
    if (s.action === "apply-schedules") {
      out.add("tpl.apply");
    }
  }
  return out;
}
