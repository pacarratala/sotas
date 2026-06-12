import { useEffect, useMemo, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Inbox, CalendarDays, Columns2, FolderKanban, Archive, StickyNote, LayoutTemplate, UserCheck, BarChart3,
  ChevronRight, ChevronDown, Plus, Trash2, Sun, Moon, LogOut, Hash, Folder, FolderOpen, Home, Briefcase, Users,
} from "lucide-react";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { usePlan } from "@/hooks/usePlan";
import { useProjects, PROJECT_COLORS } from "@/hooks/useProjects";

import { useTheme } from "@/hooks/useTheme";
import { useWorkspace } from "@/hooks/useWorkspace";
import { useSettings } from "@/hooks/useSettings";
import { useTasks } from "@/hooks/useTasks";
import { useCaptures } from "@/hooks/useCaptures";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuItem, DropdownMenuSeparator, DropdownMenuLabel,
  DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Sparkles } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ProjectTree } from "./ProjectTree";
import { FolderInitial } from "./FolderInitial";
import logoUrl from "@/assets/sotas-logo.png";

const TOUR_IDS: Record<string, string> = {
  "/inbox": "nav-inbox",
  "/today": "nav-today",
  "/upcoming": "nav-upcoming",
  "/notes": "nav-notes",
  "/archives": "nav-archives",
};

const nav = [
  { to: "/inbox", label: "Inbox", icon: Inbox, badge: true },
  { to: "/today", label: "Today", icon: CalendarDays },
  { to: "/upcoming", label: "Upcoming", icon: Columns2, chevron: true },
  { to: "/assigned", label: "Assigned to me", icon: UserCheck },
  { to: "/notes", label: "Notes", icon: StickyNote },
  { to: "/archives", label: "Archives", icon: Archive },
  { to: "/templates", label: "Templates", icon: LayoutTemplate },
  { to: "/statistics", label: "Reporting", icon: BarChart3, pro: true },
];

type DraftKind = "project" | "folder";

const PROJECT_TEMPLATES: { name: string; color: string; tasks: string[] }[] = [
  {
    name: "Client onboarding",
    color: "#5A8CB9",
    tasks: ["Send welcome email", "Schedule kickoff call", "Share project brief", "Set up shared folder", "Confirm milestones"],
  },
  {
    name: "Product launch",
    color: "#7C5AB9",
    tasks: ["Draft launch announcement", "Prepare landing page copy", "Brief design team", "Schedule social posts", "Notify customers"],
  },
  {
    name: "Personal goals",
    color: "#5AB97C",
    tasks: ["Define top 3 outcomes", "Block weekly review", "Pick a daily habit", "Set a 30-day milestone"],
  },
];

export function AppSidebar({
  collapsed,
  onToggle,
  width,
  onWidthChange,
}: {
  collapsed: boolean;
  onToggle: () => void;
  inboxCount?: number; // kept for backward compat but ignored
  width?: number;
  onWidthChange?: (w: number) => void;
}) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isFree } = usePlan();
  const { projects, createProject, updateProject, deleteProject, archiveProject } = useProjects(user?.id ?? null);
  const { theme, setTheme } = useTheme();
  const { workspace: activeWorkspace } = useWorkspace();
  const { defaultWorkspace } = useSettings();
  const wsOrder: ("personal" | "work")[] = defaultWorkspace === "personal" ? ["personal", "work"] : ["work", "personal"];
  const { tasks, createTask } = useTasks(user?.id ?? null);
  const { captures } = useCaptures(user?.id ?? null);

  const inboxTaskCount = useMemo(
    () => tasks.filter((t) => t.bucket === "inbox" && !t.completed && (activeWorkspace === "all" || t.workspace === activeWorkspace)).length,
    [tasks, activeWorkspace],
  );
  const captureCount = useMemo(
    () => captures.filter((c) => activeWorkspace === "all" || c.workspace === activeWorkspace).length,
    [captures, activeWorkspace],
  );
  const inboxCount = inboxTaskCount + captureCount;
  const inboxTitle = captureCount > 0
    ? `${inboxTaskCount} task${inboxTaskCount === 1 ? "" : "s"} • ${captureCount} capture${captureCount === 1 ? "" : "s"}`
    : `${inboxTaskCount} task${inboxTaskCount === 1 ? "" : "s"}`;

  // Debounce the animation trigger so rapid count changes (bulk edits, sync bursts)
  // don't restart the badge pop animation on every tick. Text stays live; only
  // `inboxAnimKey` changes after the value has been stable for ~400ms.
  const [inboxAnimKey, setInboxAnimKey] = useState(inboxCount);
  const lastAnimatedRef = useRef(inboxCount);
  useEffect(() => {
    if (inboxCount === lastAnimatedRef.current) return;
    const t = window.setTimeout(() => {
      lastAnimatedRef.current = inboxCount;
      setInboxAnimKey(inboxCount);
    }, 400);
    return () => window.clearTimeout(t);
  }, [inboxCount]);

  // Compute task counts per project/folder: { open, total } — workspace-scoped
  const taskCounts = useMemo(() => {
    const counts: Record<string, { open: number; total: number }> = {};
    for (const t of tasks) {
      if (t.archived || !t.project_id) continue;
      if (activeWorkspace !== "all" && t.workspace !== activeWorkspace) continue;
      if (!counts[t.project_id]) counts[t.project_id] = { open: 0, total: 0 };
      counts[t.project_id].total++;
      if (!t.completed) counts[t.project_id].open++;
    }
    return counts;
  }, [tasks, activeWorkspace]);


  // Filter projects by active workspace (show all when "all")
  const filteredProjects = activeWorkspace === "all"
    ? projects
    : (() => {
        // Keep projects/folders matching the workspace, plus parent projects whose children match
        const matchingIds = new Set(
          projects.filter((p) => p.workspace === activeWorkspace).map((p) => p.id)
        );
        // Also include parent projects if any child folder matches
        for (const p of projects) {
          if (p.parent_id && matchingIds.has(p.id)) {
            matchingIds.add(p.parent_id);
          }
        }
        return projects.filter((p) => matchingIds.has(p.id));
      })();

  const [draftKind, setDraftKind] = useState<DraftKind | null>(null);
  const [projectsCollapsed, setProjectsCollapsed] = useState(false); // always open by default
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string; isFolder: boolean } | null>(null);
  const [pendingArchive, setPendingArchive] = useState<{ id: string; name: string; isFolder: boolean; childCount: number } | null>(null);
  const [draftName, setDraftName] = useState("");
  const [draftWorkspace, setDraftWorkspace] = useState<"personal" | "work">("personal");
  const [draftParentId, setDraftParentId] = useState<string | null>(null);
  const draftRef = useRef<HTMLInputElement>(null);
  const draftNameRef = useRef("");
  const submittingRef = useRef(false);

  const parentProjects = projects.filter((p) => p.icon === "project");

  useEffect(() => {
    if (!draftKind) return;
    // Retry focus across a few frames to win against Radix's focus-restore.
    let cancelled = false;
    const tryFocus = (attempts: number) => {
      if (cancelled) return;
      const el = draftRef.current;
      if (el && document.activeElement !== el) el.focus({ preventScroll: true });
      if (attempts > 0) requestAnimationFrame(() => tryFocus(attempts - 1));
    };
    requestAnimationFrame(() => tryFocus(5));
    return () => {
      cancelled = true;
    };
  }, [draftKind]);

  const parentPresetRef = useRef(false);

  const startDraft = (kind: DraftKind) => {
    draftNameRef.current = "";
    setDraftName("");
    // Default new folders to the first available Project parent (if any)
    setDraftParentId(kind === "folder" && parentProjects[0] ? parentProjects[0].id : null);
    parentPresetRef.current = false;
    // Auto-set workspace from active filter
    setDraftWorkspace(activeWorkspace === "work" ? "work" : "personal");
    setDraftKind(kind);
  };

  const submitDraft = () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    const n = draftNameRef.current.trim();
    if (!n) {
      setDraftKind(null);
      submittingRef.current = false;
      return;
    }
    const color = PROJECT_COLORS[Math.floor(Math.random() * PROJECT_COLORS.length)];
    const kind = draftKind ?? "project";
    // If a custom workspace is active, stamp new projects with its id so they appear there.
    const wsToUse = typeof activeWorkspace === "string" && activeWorkspace.startsWith("ws_")
      ? activeWorkspace
      : draftWorkspace;
    createProject(n, color, kind, kind === "folder" ? draftParentId : null, wsToUse);
    setDraftKind(null);
    setDraftName("");
    setDraftParentId(null);
    setDraftWorkspace("personal");
    draftNameRef.current = "";
    setTimeout(() => {
      submittingRef.current = false;
    }, 50);
  };

  const cancelDraft = () => {
    setDraftKind(null);
    setDraftName("");
    setDraftParentId(null);
    draftNameRef.current = "";
  };

  const sidebarWidth = collapsed ? 56 : (width ?? 200);
  const isResizing = useRef(false);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (collapsed) return;
    e.preventDefault();
    isResizing.current = true;
    const startX = e.clientX;
    const startW = sidebarWidth;
    const onMouseMove = (ev: MouseEvent) => {
      if (!isResizing.current) return;
      const newW = Math.min(400, Math.max(160, startW + ev.clientX - startX));
      onWidthChange?.(newW);
    };
    const onMouseUp = () => {
      isResizing.current = false;
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
  };

  return (
    <aside
      data-tour="sidebar"
      className={cn(
        "relative flex flex-col h-full bg-sidebar border-r border-sidebar-border shrink-0 overflow-hidden touch-pan-y transition-[width] duration-200 ease-out"
      )}
      style={{ width: sidebarWidth }}
    >
      {/* Workspace switcher (Personal / Teams) */}
      <div className={cn("shrink-0", collapsed ? "px-1.5 pt-2" : "px-2 pt-2")}>
        <WorkspaceSwitcher collapsed={collapsed} />
      </div>

      <nav
        className={cn(
          "flex-1 overflow-y-auto overflow-x-hidden overscroll-contain",
          collapsed ? "px-1.5 py-2 space-y-1" : "px-2 py-3 space-y-1"
        )}
        onClick={(e) => {
          if (pathname.startsWith("/project/") && e.target === e.currentTarget) {
            navigate("/inbox");
          }
        }}
      >
        {nav.map((item) => {
          const active = pathname === item.to;
          const Icon = item.icon;
          if (collapsed) {
            return (
              <NavLink
                key={item.to}
                to={item.to}
                title={item.label}
                aria-label={item.label}
                className={cn(
                  "group/nav relative mx-auto flex h-9 w-9 items-center justify-center rounded-md transition-[background-color,color,box-shadow,transform] duration-300 ease-out",
                  active
                    ? "bg-sidebar-accent text-primary shadow-brand-sm"
                    : "text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-foreground hover:scale-[1.04]"
                )}
              >
                <Icon
                  key={active ? "on" : "off"}
                  className={cn(
                    "h-4 w-4 transition-transform duration-300 ease-out",
                    active ? "scale-110 animate-nav-icon" : "group-hover/nav:scale-110"
                  )}
                  strokeWidth={active ? 2.25 : 2}
                />
                {active && (
                  <span
                    aria-hidden
                    className="absolute -left-1 top-1.5 bottom-1.5 w-[3px] rounded-full [background-image:var(--gradient-sotas)] animate-nav-bar"
                  />
                )}
                {item.badge && inboxCount > 0 && (
                  <span
                    key={inboxAnimKey}
                    title={inboxTitle}
                    className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-sotas text-[10px] font-semibold text-primary-foreground flex items-center justify-center tabular-nums leading-none shadow-brand-sm animate-nav-badge"
                    aria-label={inboxTitle}
                  >
                    {inboxCount > 9 ? "9+" : inboxCount}
                  </span>
                )}
              </NavLink>
            );
          }
          return (
            <NavLink
              key={item.to}
              to={item.to}
              data-tour={TOUR_IDS[item.to]}
              onDoubleClick={(e) => {
                // System nav items are not renamable — block the browser's
                // default text-selection on double-click which can look like
                // an edit-mode field on the label.
                e.preventDefault();
              }}
              className={cn(
                "group/nav relative flex items-center gap-2 px-2 py-1.5 rounded-md text-sm select-none transition-[background-color,color,padding,transform] duration-300 ease-out",
                active
                  ? "bg-sidebar-accent text-foreground font-semibold pl-3"
                  : "text-sidebar-foreground hover:bg-sidebar-accent/60 hover:pl-2.5"
              )}
            >
              {active && (
                <span
                  aria-hidden
                  className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full [background-image:var(--gradient-sotas)] animate-nav-bar"
                />
              )}
              <span className={cn(
                "inline-flex h-4 w-4 shrink-0 items-center justify-center transition-colors duration-300",
                active ? "text-primary" : "text-sidebar-foreground/80 group-hover/nav:text-foreground"
              )}>
                <Icon
                  key={active ? "on" : "off"}
                  className={cn(
                    "h-4 w-4 transition-transform duration-300 ease-out",
                    active ? "animate-nav-icon" : "group-hover/nav:translate-x-[1px] group-hover/nav:scale-105"
                  )}
                  strokeWidth={active ? 2.25 : 2}
                />
              </span>
              <span className="flex-1 truncate">{item.label}</span>
              {(item as any).pro && isFree && (
                <span className="rounded bg-primary/10 text-primary text-[9px] font-semibold uppercase tracking-wide px-1 py-px leading-none">PRO</span>
              )}
              {item.badge && inboxCount > 0 && (
                <span
                  key={`${active}-${inboxAnimKey}`}
                  title={inboxTitle}
                  className={cn(
                    "min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold flex items-center justify-center tabular-nums leading-none transition-all duration-300 animate-nav-badge bg-sotas text-primary-foreground shadow-brand ring-1 ring-white/20 dark:ring-white/10",
                    !active && "group-hover/nav:scale-110"
                  )}
                  aria-label={inboxTitle}
                >
                  {inboxCount > 9 ? "9+" : inboxCount}
                </span>
              )}
              {item.chevron && (
                <ChevronRight className={cn(
                  "h-3.5 w-3.5 transition-all duration-300",
                  active ? "text-primary translate-x-0.5" : "text-muted-foreground/60 group-hover/nav:translate-x-0.5"
                )} />
              )}
            </NavLink>
          );
        })}

        {!collapsed && (
          <div data-tour="projects" className="group/header pt-4 pb-1 px-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setProjectsCollapsed((v) => !v)}
              className="flex items-center gap-1 text-[11px] uppercase tracking-wider text-muted-foreground/70 font-medium hover:text-foreground transition-colors"
              aria-label={projectsCollapsed ? "Expand projects" : "Collapse projects"}
            >
              <span>Projects</span>
              {projectsCollapsed ? (
                <ChevronRight className="h-4 w-4 opacity-0 group-hover/header:opacity-100 transition-opacity" strokeWidth={2.25} />
              ) : (
                <ChevronDown className="h-4 w-4 opacity-0 group-hover/header:opacity-100 transition-opacity" strokeWidth={2.25} />
              )}
            </button>
            <TooltipProvider delayDuration={150}>
              <Tooltip>
                <DropdownMenu>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <button
                        className="h-5 w-5 rounded flex items-center justify-center text-muted-foreground opacity-0 group-hover/header:opacity-100 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-opacity"
                        aria-label="Add project or folder"
                      >
                        <Plus className="h-3.5 w-3.5" strokeWidth={2.25} />
                      </button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <DropdownMenuContent
                    align="end"
                    className="w-52"
                    onCloseAutoFocus={(e) => e.preventDefault()}
                  >
                    <DropdownMenuItem onSelect={() => startDraft("project")} className="gap-2">
                      <Hash className="h-4 w-4 text-muted-foreground" />
                      <span>Project</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => startDraft("folder")} className="gap-2">
                      <Folder className="h-4 w-4 text-muted-foreground" />
                      <span>Folder</span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-muted-foreground">From template</DropdownMenuLabel>
                    {PROJECT_TEMPLATES.map((tpl) => (
                      <DropdownMenuItem
                        key={tpl.name}
                        className="gap-2"
                        onSelect={async () => {
                          const ws = activeWorkspace;
                          const { data } = await createProject(tpl.name, tpl.color, "project", null, ws);
                          if (data) {
                            await Promise.all(
                              tpl.tasks.map((title) =>
                                createTask({ title, bucket: "inbox", project_id: data.id, workspace: ws })
                              )
                            );
                          }
                        }}
                      >
                        <Sparkles className="h-4 w-4 text-muted-foreground" />
                        <span>{tpl.name}</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                <TooltipContent side="top">Add project or folder</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
        )}

        {/* In "all" mode, the "+" button moves into each workspace header (hover) */}

        {!collapsed && !projectsCollapsed && draftKind && !parentPresetRef.current && (
          <div className="px-2 space-y-1">
            <div className="flex items-center gap-2 px-2 py-1.5 rounded-md bg-sidebar-accent border border-sidebar-border">
              {draftKind === "project" ? (
                <Hash className="h-4 w-4 text-muted-foreground shrink-0" />
              ) : (
                <Folder className="h-4 w-4 text-muted-foreground shrink-0" />
              )}
              <input
                ref={draftRef}
                
                value={draftName}
                onChange={(e) => {
                  draftNameRef.current = e.target.value;
                  setDraftName(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    submitDraft();
                  }
                  if (e.key === "Escape") {
                    e.preventDefault();
                    cancelDraft();
                  }
                }}
                placeholder={draftKind === "folder" ? "New folder" : "New project"}
                className="flex-1 bg-transparent outline-none text-sm placeholder:text-muted-foreground"
              />
            </div>
            {draftKind === "folder" && !parentPresetRef.current && (
              <div className="px-1">
                <label className="block text-[10px] uppercase tracking-wider text-muted-foreground/70 mb-1">
                  Parent project
                </label>
                <select
                  value={draftParentId ?? ""}
                  onChange={(e) => setDraftParentId(e.target.value || null)}
                  className="w-full text-xs px-2 py-1.5 rounded-md bg-background border border-sidebar-border outline-none focus:border-primary/40"
                >
                  <option value="">— None (root folder)</option>
                  {parentProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                {!draftParentId && (
                  <p className="mt-1 text-[10px] text-amber-600 dark:text-amber-400">
                    Will be created at root (no parent project)
                  </p>
                )}
              </div>
            )}
            {activeWorkspace === "all" && (
              <div className="px-1">
                <label className="block text-[10px] uppercase tracking-wider text-muted-foreground/70 mb-1">
                  Workspace
                </label>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setDraftWorkspace("personal")}
                    className={cn(
                      "flex-1 text-xs px-2 py-1.5 rounded-md border transition-colors",
                      draftWorkspace === "personal"
                        ? "border-primary bg-primary/10 text-primary font-medium"
                        : "border-sidebar-border text-muted-foreground hover:bg-sidebar-accent/60"
                    )}
                  >
                    Personal
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraftWorkspace("work")}
                    className={cn(
                      "flex-1 text-xs px-2 py-1.5 rounded-md border transition-colors",
                      draftWorkspace === "work"
                        ? "border-primary bg-primary/10 text-primary font-medium"
                        : "border-sidebar-border text-muted-foreground hover:bg-sidebar-accent/60"
                    )}
                  >
                    Work
                  </button>
                </div>
              </div>
            )}
            <div className="flex items-center justify-end gap-1 px-1">
              <button
                type="button"
                onClick={cancelDraft}
                className="px-2 py-1 text-xs rounded-md text-muted-foreground hover:bg-sidebar-accent/60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={submitDraft}
                disabled={!draftName.trim()}
                className="btn-sotas px-2.5 py-1 text-xs rounded-md disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Create
              </button>
            </div>
          </div>
        )}

        {!collapsed && !projectsCollapsed && filteredProjects.length === 0 && !draftKind && (
          <div className="px-2 py-3 text-xs text-muted-foreground/80 leading-relaxed flex items-start gap-2">
            <FolderKanban className="h-3.5 w-3.5 mt-0.5 shrink-0" />
            <span>Create Projects to organize tasks</span>
          </div>
        )}

        {!collapsed && !projectsCollapsed && filteredProjects.length > 0 && (
          <WorkspaceGroupedProjects
            projects={filteredProjects}
            activeWorkspace={activeWorkspace}
            wsOrder={wsOrder}
            taskCounts={taskCounts}
            pathname={pathname}
             onMove={(id, parentId) => updateProject(id, { parent_id: parentId })}
             onReorder={(id, pos) => updateProject(id, { position: pos })}
            onRequestDelete={(p) => setPendingDelete(p)}
            onUpdate={(id, fields) => updateProject(id, fields)}
            onAddProject={(workspace) => {
              draftNameRef.current = "";
              setDraftName("");
              setDraftParentId(null);
              parentPresetRef.current = false;
              setDraftWorkspace(workspace);
              setDraftKind("project");
            }}
            onArchive={(id) => {
              const p = projects.find((pr) => pr.id === id);
              if (!p) return;
              const isFolder = p.icon === "folder";
              const childCount = isFolder ? 0 : projects.filter((c) => c.parent_id === id).length;
              setPendingArchive({ id, name: p.name, isFolder, childCount });
            }}
            onAddFolder={(parentId) => {
              setDraftParentId(parentId);
              parentPresetRef.current = true;
              setDraftKind("folder");
              draftNameRef.current = "";
              setDraftName("");
              setDraftWorkspace(activeWorkspace === "work" ? "work" : "personal");
            }}
            inlineDraft={draftKind === "folder" && parentPresetRef.current && draftParentId ? {
              parentId: draftParentId,
              name: draftName,
              onChange: (val: string) => { draftNameRef.current = val; setDraftName(val); },
              onSubmit: submitDraft,
              onCancel: cancelDraft,
              inputRef: draftRef,
            } : null}
          />
        )}

        {collapsed && (() => {
          const byName = (a: typeof filteredProjects[number], b: typeof filteredProjects[number]) =>
            a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
          const allParents = filteredProjects.filter((p) => !p.parent_id);
          const childrenOf = (pid: string) =>
            filteredProjects.filter((c) => c.parent_id === pid).sort(byName);

          // Workspace order: personal first, then work (alphabetical within each).
          const wsRank = (ws: string) => {
            const i = wsOrder.indexOf(ws as "personal" | "work");
            return i === -1 ? 99 : i;
          };
          const parents = [...allParents].sort((a, b) => {
            const r = wsRank(a.workspace) - wsRank(b.workspace);
            return r !== 0 ? r : byName(a, b);
          });
          const orphans = filteredProjects.filter(
            (p) => p.parent_id && !parents.some((par) => par.id === p.parent_id),
          );

          type Group = { parent: typeof filteredProjects[number] | null; items: typeof filteredProjects };
          const groups: Group[] = parents.map((par) => ({ parent: par, items: childrenOf(par.id) }));
          orphans.forEach((p) => groups.push({ parent: null, items: [p] }));

          const renderItem = (p: typeof filteredProjects[number]) => {
            const isActive = pathname === `/project/${p.id}`;
            const isFolder = p.icon === "folder";
            let open = 0, total = 0;
            const own = taskCounts[p.id];
            if (own) { open += own.open; total += own.total; }
            if (!isFolder) {
              for (const c of childrenOf(p.id)) {
                const cc = taskCounts[c.id];
                if (cc) { open += cc.open; total += cc.total; }
              }
            }
            const counterText = total > 0 ? `${total - open}/${total}` : null;
            return (
              <Tooltip key={p.id}>
                <TooltipTrigger asChild>
                  <NavLink
                    to={`/project/${p.id}`}
                    aria-label={p.name}
                    className={cn(
                      "relative mx-auto flex h-9 w-9 items-center justify-center rounded-md transition-colors",
                      isActive
                        ? "bg-[#eff6ff] text-sidebar-accent-foreground"
                        : "text-sidebar-foreground hover:bg-sidebar-accent/60",
                    )}
                  >
                    {isActive && (
                      <span
                        aria-hidden
                        className="absolute -left-1.5 top-1.5 bottom-1.5 w-[3px] rounded-full bg-[#2f5fe0]"
                      />
                    )}
                    {isFolder ? (
                      <FolderInitial name={p.name} active={isActive} />
                    ) : (
                      <>
                        <Folder
                          className={cn("h-5 w-5", isActive ? "text-primary" : "text-muted-foreground")}
                          strokeWidth={isActive ? 2.5 : 2}
                        />
                        {p.color && (
                          <span
                            aria-hidden
                            className="absolute bottom-0.5 right-0.5 h-2 w-2 rounded-full ring-1 ring-sidebar"
                            style={{ backgroundColor: p.color }}
                          />
                        )}
                      </>
                    )}
                  </NavLink>
                </TooltipTrigger>
                <TooltipContent side="right" className="bg-[#1f2937] text-white text-[12px] rounded-md">
                  {p.name}{counterText ? ` · ${counterText}` : ""}
                </TooltipContent>
              </Tooltip>
            );
          };

          return (
            <TooltipProvider delayDuration={200}>
              <div className="flex flex-col">
                {groups.map((g, gi) => {
                  const hasChildren = !!g.parent && g.items.length > 0;
                  return (
                    <div
                      key={g.parent?.id ?? `orphan-${gi}`}
                      className={cn("relative flex flex-col gap-1", gi > 0 && "mt-4")}
                    >
                      {/* tree connector */}
                      {hasChildren && (
                        <span
                          aria-hidden
                          className="pointer-events-none absolute left-1/2 -translate-x-1/2 w-px bg-[#e5e7eb]"
                          style={{ top: 36, bottom: 18 }}
                        />
                      )}
                      {g.parent && renderItem(g.parent)}
                      {g.items.map(renderItem)}
                    </div>
                  );
                })}
              </div>
            </TooltipProvider>
          );
        })()}
      </nav>

      <div className="px-2 pb-2 space-y-1">
        {!collapsed && (
          <div className="px-2 py-1">
            <div className="inline-flex items-center rounded-md border border-sidebar-border bg-sidebar-accent/40 p-0.5 h-7">
              <button
                onClick={() => setTheme("light")}
                aria-label="Light mode"
                title="Light mode"
                className={cn(
                  "h-full w-9 inline-flex items-center justify-center rounded-[4px] transition-colors",
                  theme === "light"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Sun className="h-4 w-4" />
              </button>
              <button
                onClick={() => setTheme("dark")}
                aria-label="Dark mode"
                title="Dark mode"
                className={cn(
                  "h-full w-9 inline-flex items-center justify-center rounded-[4px] transition-colors",
                  theme === "dark"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
              <Moon className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
        <button
          onClick={() => navigate("/teams?create=1")}
          className={cn(
            "w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm text-sidebar-foreground hover:bg-sidebar-accent/60 transition-colors",
            collapsed && "justify-center"
          )}
          aria-label="Create a team"
          title="Create a team"
        >
          <Users className="h-4 w-4 shrink-0" />
          {!collapsed && <span className="flex-1 text-left">Create a team</span>}
        </button>
        <button
          onClick={() => supabase.auth.signOut()}
          className={cn(
            "w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm text-sidebar-foreground hover:bg-sidebar-accent/60 transition-colors",
            collapsed && "justify-center"
          )}
          aria-label="Log out"
          title="Log out"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!collapsed && <span className="flex-1 text-left">Log out</span>}
        </button>
      </div>

      <AlertDialog
        open={!!pendingDelete}
        onOpenChange={(open) => !open && setPendingDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {pendingDelete?.isFolder ? "folder" : "project"} "{pendingDelete?.name}"?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. Associated tasks won't be deleted but will lose their link to this {pendingDelete?.isFolder ? "folder" : "project"}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pendingDelete) deleteProject(pendingDelete.id);
                setPendingDelete(null);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!pendingArchive}
        onOpenChange={(open) => !open && setPendingArchive(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Archive {pendingArchive?.isFolder ? "folder" : "project"} "{pendingArchive?.name}"?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pendingArchive && !pendingArchive.isFolder && pendingArchive.childCount > 0
                ? `This will also archive ${pendingArchive.childCount} sub-folder${pendingArchive.childCount > 1 ? "s" : ""}. You can restore them from Archives.`
                : "You can restore it later from Archives."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pendingArchive) archiveProject(pendingArchive.id);
                setPendingArchive(null);
              }}
            >
              Archive
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {/* Resize handle */}
      {!collapsed && (
        <div
          onMouseDown={handleMouseDown}
          className="absolute top-0 right-0 w-1 h-full cursor-col-resize group/resize z-10 hover:bg-primary/20 active:bg-primary/30 transition-colors"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize sidebar"
        >
          <div className="absolute inset-y-0 -left-0.5 -right-0.5" />
        </div>
      )}
    </aside>
  );
}

/* ── Workspace-grouped project sections ───────────── */

type WorkspaceGroupedProps = {
  projects: import("@/hooks/useProjects").Project[];
  activeWorkspace: string;
  wsOrder: ("personal" | "work")[];
  taskCounts: Record<string, { open: number; total: number }>;
  pathname: string;
  onMove: (id: string, parentId: string | null) => void;
  onReorder: (id: string, newPosition: number) => void;
  onRequestDelete: (p: { id: string; name: string; isFolder: boolean }) => void;
  onUpdate: (id: string, fields: { name?: string; workspace?: string }) => void;
  onAddFolder: (parentId: string) => void;
  onAddProject?: (workspace: "personal" | "work") => void;
  onArchive: (id: string) => void;
  inlineDraft: Parameters<typeof ProjectTree>[0]["inlineDraft"];
};

function WorkspaceGroupedProjects({
  projects, activeWorkspace, wsOrder, taskCounts, pathname, onMove, onReorder, onRequestDelete, onUpdate, onAddFolder, onAddProject, onArchive, inlineDraft,
}: WorkspaceGroupedProps) {
  // When a specific workspace filter is active, render a single flat tree (no headers)
  if (activeWorkspace !== "all") {
    return (
      <div className="px-2">
        <ProjectTree
          projects={projects}
          pathname={pathname}
           onMove={onMove}
           onReorder={onReorder}
          onRequestDelete={onRequestDelete}
          onUpdate={onUpdate}
          onAddFolder={onAddFolder}
          onArchive={onArchive}
          inlineDraft={inlineDraft}
          taskCounts={taskCounts}
        />
      </div>
    );
  }

  // Split into personal / work groups (top-level by workspace; children follow parent)
  const parentWorkspaceMap = new Map<string, string>();
  for (const p of projects) {
    if (!p.parent_id) parentWorkspaceMap.set(p.id, p.workspace);
  }

  const byName = (a: import("@/hooks/useProjects").Project, b: import("@/hooks/useProjects").Project) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  const personalProjects = projects.filter((p) => {
    const ws = p.parent_id ? parentWorkspaceMap.get(p.parent_id) : p.workspace;
    return ws === "personal";
  }).sort(byName);
  const workProjects = projects.filter((p) => {
    const ws = p.parent_id ? parentWorkspaceMap.get(p.parent_id) : p.workspace;
    return ws === "work";
  }).sort(byName);

  const sectionMap = {
    personal: { key: "personal" as const, label: "PERSONAL", projects: personalProjects },
    work: { key: "work" as const, label: "WORK", projects: workProjects },
  };
  const sections = wsOrder.map((k) => sectionMap[k]);

  return (
    <div className="px-2 space-y-4">
      {sections.map((s) => {
        if (s.projects.length === 0) return null;
        return (
          <WorkspaceSection
            key={s.key}
            sectionKey={s.key}
            label={s.label}
            projects={s.projects}
            pathname={pathname}
            onMove={onMove}
            onReorder={onReorder}
            onRequestDelete={onRequestDelete}
            onUpdate={onUpdate}
            onAddFolder={onAddFolder}
            onAddProject={onAddProject ? () => onAddProject(s.key) : undefined}
            onArchive={onArchive}
            inlineDraft={inlineDraft}
            taskCounts={taskCounts}
          />
        );
      })}
    </div>
  );
}

function WorkspaceSection({
  sectionKey, label, projects, pathname,
  onMove, onReorder, onRequestDelete, onUpdate, onAddFolder, onAddProject, onArchive, inlineDraft, taskCounts,
}: {
  sectionKey: "personal" | "work";
  label: string;
  projects: import("@/hooks/useProjects").Project[];
  pathname: string;
  onMove: (id: string, parentId: string | null) => void;
  onReorder: (id: string, newPosition: number) => void;
  onRequestDelete: (p: { id: string; name: string; isFolder: boolean }) => void;
  onUpdate: (id: string, fields: { name?: string; workspace?: string }) => void;
  onAddFolder: (parentId: string) => void;
  onAddProject?: () => void;
  onArchive: (id: string) => void;
  inlineDraft: Parameters<typeof ProjectTree>[0]["inlineDraft"];
  taskCounts: Record<string, { open: number; total: number }>;
}) {
  const storageKey = `sidebar_workspace_collapsed_${sectionKey}`;
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try { return localStorage.getItem(storageKey) === "true"; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem(storageKey, String(collapsed)); } catch { /* ignore */ }
  }, [collapsed, storageKey]);

  return (
    <div className="group/ws">
      <div className="w-full flex items-center justify-between pr-1 rounded-md hover:bg-[#f9fafb] dark:hover:bg-sidebar-accent/40 transition-colors">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-expanded={!collapsed}
          className="flex-1 flex items-center justify-between px-3 py-2 text-left"
        >
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6b7280]">
            {label}
          </span>
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 text-muted-foreground transition-transform duration-150",
              collapsed && "-rotate-90"
            )}
            strokeWidth={2.25}
          />
        </button>
        {onAddProject && (
          <TooltipProvider delayDuration={200}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onAddProject(); }}
                  aria-label={`New project in ${label.toLowerCase()}`}
                  className="ml-1 h-5 w-5 rounded flex items-center justify-center text-muted-foreground opacity-0 group-hover/ws:opacity-100 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-opacity"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={2.25} />
                </button>
              </TooltipTrigger>
              <TooltipContent side="top">New project</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
      </div>
      {!collapsed && (
        <div className="mt-0.5">
          <ProjectTree
            projects={projects}
            pathname={pathname}
            onMove={onMove}
            onReorder={onReorder}
            onRequestDelete={onRequestDelete}
            onUpdate={onUpdate}
            onAddFolder={onAddFolder}
            onArchive={onArchive}
            inlineDraft={inlineDraft}
            sortByName
            taskCounts={taskCounts}
          />
        </div>
      )}
    </div>
  );
}
