/**
 * Registry of app-wide actions surfaced in the Command Palette.
 *
 * An action is a pure descriptor: it carries an id, a label, an icon, fuzzy
 * search keywords, an optional keyboard hint and a handler. Dynamic entries
 * (e.g. one row per client) are generated at registry-build time by
 * `buildCommandActions(ctx)` so they can react to data changes.
 *
 * Each static action carries a `category` (used internally to group/document
 * the registry) and a `priority` (1–3). Priority 1 = "top action" — eligible
 * to show in the empty-input ACTIONS section. Priority 2/3 are only revealed
 * via the "Show all actions" toggle or when the input is non-empty (and
 * matches the fuzzy filter).
 *
 * Some actions are gated by runtime context — e.g. "Stop current timer" only
 * appears when a timer is running. Gating happens via `contextFilter`, which
 * is evaluated once at build time from the same context object.
 *
 * The registry stays decoupled from the UI: handlers are plain callbacks
 * accepting no arguments. Special "picker" actions (Start timer, Apply
 * template) return a sentinel via `pickerMode` instead of running a handler;
 * the palette switches to a sub-mode and picks the target.
 */
import type { LucideIcon } from "lucide-react";
import {
  Inbox,
  Sun,
  CalendarDays,
  StickyNote,
  Archive,
  LayoutTemplate,
  Receipt,
  Briefcase,
  Home,
  Layers,
  Moon,
  LogOut,
  Play,
  Clock,
  Plus,
  FolderKanban,
} from "lucide-react";


export type PickerMode = "timer-task" | "apply-template";

export type CommandActionCategory =
  | "navigation"
  | "state"
  | "timer"
  | "templates";

export interface CommandAction {
  id: string;
  label: string;
  /** Short tag rendered as the right-side context (e.g. "Navigate"). */
  group: "Navigate" | "Workspace" | "Appearance" | "Account" | "Timer" | "Templates";
  /** Logical bucket used by the registry/tests. */
  category: CommandActionCategory;
  /** 1 = surfaced in empty state, 2/3 = revealed via "Show all" / search. */
  priority: 1 | 2 | 3;
  icon: LucideIcon;
  /** Extra strings used by the cmdk fuzzy matcher in addition to `label`. */
  keywords: string[];
  /** Optional keyboard hint shown on the right (e.g. "⌘1"). Display-only. */
  shortcut?: string;
  /** Runs when the user picks the action. Mutually exclusive with pickerMode. */
  handler?: () => void;
  /** When set, selecting the action switches the palette into a sub-picker. */
  pickerMode?: PickerMode;
}

export interface CommandActionsContext {
  navigate: (to: string) => void;

  // Workspace
  workspace: string;
  setWorkspace: (w: any) => void;

  // Theme
  toggleTheme: () => void;
  isDarkMode?: boolean;

  // Account
  signOut: () => void;

  // Timer
  isTimerRunning: boolean;
  activeTimerLabel?: string;
  stopTimer: () => void;
  openManualTimeEntry: () => void;

  // Dynamic data — already filtered to the current workspace.
  clients: Array<{ id: string; name: string }>;
}

/**
 * Build the action registry for the current app context.
 * Dynamic entries (clients) are spread inline. Actions whose context is
 * inapplicable (e.g. switch-to-workspace when already on it) are filtered out.
 */
export function buildCommandActions(ctx: CommandActionsContext): CommandAction[] {
  const actions: CommandAction[] = [
    // -------- Navigation --------
    { id: "nav.inbox",     label: "Go to Inbox",     group: "Navigate", category: "navigation", priority: 1, icon: Inbox,          keywords: ["inbox", "in"],                shortcut: "1", handler: () => ctx.navigate("/inbox") },
    { id: "nav.today",     label: "Go to Today",     group: "Navigate", category: "navigation", priority: 1, icon: Sun,            keywords: ["today", "tdy"],               shortcut: "2", handler: () => ctx.navigate("/today") },
    { id: "nav.upcoming",  label: "Go to Upcoming",  group: "Navigate", category: "navigation", priority: 2, icon: CalendarDays,   keywords: ["upcoming", "later", "next"],  shortcut: "3", handler: () => ctx.navigate("/upcoming") },
    { id: "nav.notes",     label: "Go to Notes",     group: "Navigate", category: "navigation", priority: 2, icon: StickyNote,     keywords: ["notes"],                      shortcut: "4", handler: () => ctx.navigate("/notes") },
    { id: "nav.archives",  label: "Go to Archives",  group: "Navigate", category: "navigation", priority: 3, icon: Archive,        keywords: ["archives", "archive", "done"], shortcut: "5", handler: () => ctx.navigate("/archives") },
    { id: "nav.templates", label: "Go to Templates", group: "Navigate", category: "navigation", priority: 3, icon: LayoutTemplate, keywords: ["templates"],                                   handler: () => ctx.navigate("/templates") },
    { id: "nav.settings.reports", label: "Go to Reports & billing", group: "Navigate", category: "navigation", priority: 3, icon: Receipt, keywords: ["settings", "reports", "billing", "plan"], handler: () => ctx.navigate("/profile?tab=reports") },
  ];

  // Dynamic clients (one entry per root project in current workspace).
  // These are NOT priority-1 navigation actions — they surface only on search.
  for (const c of ctx.clients) {
    actions.push({
      id: `nav.client.${c.id}`,
      label: `Go to ${c.name}`,
      group: "Navigate",
      category: "navigation",
      priority: 3,
      icon: FolderKanban,
      keywords: ["client", c.name],
      handler: () => ctx.navigate(`/clients/${c.id}`),
    });
  }

  // -------- Workspace switching (contextFilter: hide when already active) --
  if (ctx.workspace !== "work") {
    actions.push({ id: "ws.work", label: "Switch to Work workspace", group: "Workspace", category: "state", priority: 2, icon: Briefcase, keywords: ["workspace", "work", "switch"], handler: () => ctx.setWorkspace("work") });
  }
  if (ctx.workspace !== "personal") {
    actions.push({ id: "ws.personal", label: "Switch to Personal workspace", group: "Workspace", category: "state", priority: 2, icon: Home, keywords: ["workspace", "personal", "switch"], handler: () => ctx.setWorkspace("personal") });
  }
  if (ctx.workspace !== "all") {
    actions.push({ id: "ws.all", label: "Switch to All workspaces", group: "Workspace", category: "state", priority: 3, icon: Layers, keywords: ["workspace", "all", "switch"], handler: () => ctx.setWorkspace("all") });
  }

  // -------- Appearance --------
  actions.push({
    id: "theme.toggle",
    label: ctx.isDarkMode ? "Toggle light mode" : "Toggle dark mode",
    group: "Appearance",
    category: "state",
    priority: 3,
    icon: ctx.isDarkMode ? Sun : Moon,
    keywords: ["theme", "dark", "light", "appearance"],
    handler: ctx.toggleTheme,
  });

  // -------- Account --------
  actions.push({ id: "auth.logout", label: "Log out", group: "Account", category: "state", priority: 3, icon: LogOut, keywords: ["logout", "sign out", "quit"], handler: ctx.signOut });

  // -------- Timer --------
  // Note: "Stop current timer" lives in SUGGESTED (transient/contextual),
  // not here in the persistent ACTIONS registry.
  if (!ctx.isTimerRunning) {
    actions.push({
      id: "timer.start",
      label: "Start timer…",
      group: "Timer",
      category: "timer",
      priority: 1,
      icon: Play,
      keywords: ["timer", "start", "track"],
      pickerMode: "timer-task",
    });
  }
  actions.push({ id: "timer.manual", label: "Add manual time entry…", group: "Timer", category: "timer", priority: 2, icon: Clock, keywords: ["time", "manual", "entry", "log"], handler: ctx.openManualTimeEntry });


  // -------- Templates --------
  actions.push({ id: "tpl.apply", label: "Apply template…", group: "Templates", category: "templates", priority: 2, icon: LayoutTemplate, keywords: ["template", "apply"], pickerMode: "apply-template" });
  actions.push({ id: "tpl.new",   label: "Create new template", group: "Templates", category: "templates", priority: 3, icon: Plus, keywords: ["template", "new", "create"], handler: () => ctx.navigate("/templates/new") });

  return actions;
}

/**
 * Simple fuzzy match: every char of `query` must appear in `hay` in order.
 * Returns `true` for empty queries.
 */
export function fuzzyMatch(hay: string, query: string): boolean {
  if (!query) return true;
  const h = hay.toLowerCase();
  const q = query.toLowerCase();
  let i = 0;
  for (const ch of h) {
    if (ch === q[i]) i++;
    if (i === q.length) return true;
  }
  return i === q.length;
}

/** Match an action against the input via label + keywords. */
export function actionMatches(action: CommandAction, query: string): boolean {
  if (!query) return true;
  if (fuzzyMatch(action.label, query)) return true;
  return action.keywords.some((k) => fuzzyMatch(k, query));
}

// ---------------------------------------------------------------------------
// Recently-used tracking (localStorage)
// ---------------------------------------------------------------------------

const RECENT_KEY = "sotas_recent_actions";
const RECENT_MAX = 20;

export function getRecentActions(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x) => typeof x === "string").slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

export function pushRecentAction(id: string): void {
  if (typeof window === "undefined") return;
  try {
    const prev = getRecentActions().filter((x) => x !== id);
    const next = [id, ...prev].slice(0, RECENT_MAX);
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* noop */
  }
}
