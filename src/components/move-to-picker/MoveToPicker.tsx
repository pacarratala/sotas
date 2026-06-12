import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, Briefcase, Home, Inbox, Folder, CornerDownLeft, Clock, X } from "lucide-react";
import { toast } from "sonner";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { useBreakpoint } from "@/hooks/useBreakpoint";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useTasks, type Task } from "@/hooks/useTasks";
import { useNotes } from "@/hooks/useNotes";
import { useWorkspace } from "@/hooks/useWorkspace";
import { FolderInitial } from "@/components/app/FolderInitial";
import { getRecentDestinations, pushRecentDestination } from "./recentDestinations";

type Project = {
  id: string;
  user_id: string;
  name: string;
  color: string;
  icon: string | null;
  parent_id: string | null;
  workspace: string;
  archived: boolean;
};

type Row =
  | { kind: "header"; key: string; label: string; icon?: "work" | "personal" | "custom"; customIcon?: string; customColor?: string }
  | { kind: "inbox"; key: string }
  | { kind: "client"; key: string; project: Project; done: number; total: number; isRecent?: boolean; breadcrumb?: string }
  | { kind: "subproject"; key: string; project: Project; parent: Project | null; done: number; total: number; isRecent?: boolean; breadcrumb?: string };

type SelectableRow = Exclude<Row, { kind: "header" }>;

function normalizeWorkspace(w?: string | null): string {
  const v = (w || "").toLowerCase();
  if (v === "work") return "work";
  if (v.startsWith("ws_")) return v;
  return "personal";
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  if (!query) return <>{text}</>;
  const i = text.toLowerCase().indexOf(query.toLowerCase());
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <span className="font-semibold text-foreground">{text.slice(i, i + query.length)}</span>
      {text.slice(i + query.length)}
    </>
  );
}

export interface MoveToPickerProps {
  taskIds: string[];
  noteIds?: string[];
  isOpen: boolean;
  onClose: () => void;
}

export function MoveToPicker({ taskIds, noteIds = [], isOpen, onClose }: MoveToPickerProps) {
  const { user } = useAuth();
  const uid = user?.id ?? null;
  const { customWorkspaces } = useWorkspace();
  const { updateTask } = useTasks(uid);
  const { notes: allNotes, updateNote } = useNotes(uid);
  const { isMobile } = useBreakpoint();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const isNoteMode = noteIds.length > 0;

  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const { data: allProjects = [] } = useQuery<Project[]>({
    queryKey: ["projects", uid],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("projects")
        .select("*")
        .eq("archived", false)
        .order("position", { ascending: true });
      if (error) throw error;
      return (data as Project[]).map((p) => ({ ...p, workspace: normalizeWorkspace(p.workspace) }));
    },
    enabled: !!uid && isOpen,
    staleTime: 30_000,
  });

  const { data: allTasks = [] } = useQuery<Task[]>({
    queryKey: ["tasks", uid],
    enabled: !!uid && isOpen,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("tasks").select("*");
      if (error) throw error;
      return data as Task[];
    },
  });

  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [isOpen]);

  const ratioByProject = useMemo(() => {
    const map = new Map<string, { done: number; total: number }>();
    for (const t of allTasks) {
      if (!t.project_id || t.archived) continue;
      const r = map.get(t.project_id) ?? { done: 0, total: 0 };
      r.total += 1;
      if (t.completed) r.done += 1;
      map.set(t.project_id, r);
    }
    const agg = new Map<string, { done: number; total: number }>(map);
    for (const p of allProjects) {
      if (p.parent_id) {
        const r = map.get(p.id) ?? { done: 0, total: 0 };
        const parentR = agg.get(p.parent_id) ?? { done: 0, total: 0 };
        agg.set(p.parent_id, { done: parentR.done + r.done, total: parentR.total + r.total });
      }
    }
    return agg;
  }, [allTasks, allProjects]);

  const projectById = useMemo(() => {
    const m = new Map<string, Project>();
    for (const p of allProjects) m.set(p.id, p);
    return m;
  }, [allProjects]);

  const workspaceList = useMemo(() => {
    const wsKeys = new Set<string>();
    for (const p of allProjects) wsKeys.add(p.workspace);
    const list: Array<{ key: string; label: string; icon: "work" | "personal" | "custom"; customIcon?: string; customColor?: string }> = [];
    list.push({ key: "work", label: "Work workspace", icon: "work" });
    list.push({ key: "personal", label: "Personal workspace", icon: "personal" });
    for (const cw of customWorkspaces) {
      if (wsKeys.has(cw.id)) list.push({ key: cw.id, label: cw.name, icon: "custom", customIcon: cw.icon, customColor: cw.color });
    }
    return list;
  }, [allProjects, customWorkspaces]);

  const matchesQuery = useCallback(
    (p: Project) => {
      if (!query) return true;
      const q = query.toLowerCase();
      if (p.name.toLowerCase().includes(q)) return true;
      const parent = p.parent_id ? projectById.get(p.parent_id) : null;
      if (parent?.name.toLowerCase().includes(q)) return true;
      const wsLabel = p.workspace === "work" ? "work" : p.workspace === "personal" ? "personal" : (customWorkspaces.find((c) => c.id === p.workspace)?.name ?? "").toLowerCase();
      if (wsLabel.includes(q)) return true;
      return false;
    },
    [query, projectById, customWorkspaces],
  );

  const recentRows = useMemo<Row[]>(() => {
    const ids = getRecentDestinations().slice(0, 3);
    if (ids.length === 0) return [];
    const out: Row[] = [];
    for (const id of ids) {
      if (id === "inbox") continue;
      const p = projectById.get(id);
      if (!p) continue;
      if (!matchesQuery(p)) continue;
      const parent = p.parent_id ? projectById.get(p.parent_id) : null;
      const wsLabel = p.workspace === "work" ? "Work" : p.workspace === "personal" ? "Personal" : (customWorkspaces.find((c) => c.id === p.workspace)?.name ?? p.workspace);
      const breadcrumb = parent ? `${parent.name} › ${wsLabel}` : wsLabel;
      const r = ratioByProject.get(p.id) ?? { done: 0, total: 0 };
      if (p.parent_id) {
        out.push({ kind: "subproject", key: `recent-${p.id}`, project: p, parent, done: r.done, total: r.total, isRecent: true, breadcrumb });
      } else {
        out.push({ kind: "client", key: `recent-${p.id}`, project: p, done: r.done, total: r.total, isRecent: true, breadcrumb });
      }
    }
    return out;
  }, [projectById, matchesQuery, ratioByProject, customWorkspaces]);

  const rows = useMemo<Row[]>(() => {
    const all: Row[] = [];
    all.push({ kind: "header", key: "h-quick", label: "Quick" });
    all.push({ kind: "inbox", key: "row-inbox" });
    if (recentRows.length > 0) {
      all.push({ kind: "header", key: "h-recent", label: "Recent" });
      all.push(...recentRows);
    }
    for (const ws of workspaceList) {
      const wsProjects = allProjects.filter((p) => p.workspace === ws.key);
      if (wsProjects.length === 0 && query) continue;
      const clients = wsProjects.filter((p) => !p.parent_id).sort((a, b) => a.name.localeCompare(b.name));
      const wsRows: Row[] = [];
      for (const client of clients) {
        const children = wsProjects.filter((p) => p.parent_id === client.id).sort((a, b) => a.name.localeCompare(b.name));
        const clientMatches = matchesQuery(client);
        const matchingChildren = children.filter((c) => matchesQuery(c));
        const showClient = clientMatches || matchingChildren.length > 0;
        if (!showClient) continue;
        const clientR = ratioByProject.get(client.id) ?? { done: 0, total: 0 };
        wsRows.push({ kind: "client", key: `c-${client.id}`, project: client, done: clientR.done, total: clientR.total });
        const childrenToShow = clientMatches ? children : matchingChildren;
        for (const child of childrenToShow) {
          const r = ratioByProject.get(child.id) ?? { done: 0, total: 0 };
          wsRows.push({ kind: "subproject", key: `s-${child.id}`, project: child, parent: client, done: r.done, total: r.total });
        }
      }
      if (wsRows.length === 0) continue;
      all.push({ kind: "header", key: `h-ws-${ws.key}`, label: ws.label, icon: ws.icon, customIcon: ws.customIcon, customColor: ws.customColor });
      all.push(...wsRows);
    }
    return all;
  }, [allProjects, workspaceList, recentRows, query, matchesQuery, ratioByProject]);

  const selectableRows = useMemo(() => rows.filter((r): r is SelectableRow => r.kind !== "header"), [rows]);

  useEffect(() => {
    setActiveIndex((i) => {
      if (selectableRows.length === 0) return 0;
      return Math.min(i, selectableRows.length - 1);
    });
  }, [selectableRows.length]);

  useEffect(() => {
    if (!listRef.current) return;
    const el = listRef.current.querySelector<HTMLElement>(`[data-row-index="${activeIndex}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const performMove = useCallback(
    async (target: SelectableRow) => {
      if (taskIds.length === 0 && noteIds.length === 0) {
        onClose();
        return;
      }
      let newProjectId: string | null = null;
      let breadcrumb = isNoteMode ? "General" : "Inbox";
      let recentId = "inbox";
      if (target.kind === "inbox") {
        newProjectId = null;
      } else {
        const p = target.project;
        newProjectId = p.id;
        recentId = p.id;
        const parent = target.kind === "subproject" ? target.parent : null;
        const wsLabel = p.workspace === "work" ? "Work" : p.workspace === "personal" ? "Personal" : (customWorkspaces.find((c) => c.id === p.workspace)?.name ?? p.workspace);
        breadcrumb = parent ? `${parent.name} › ${p.name}` : `${wsLabel} › ${p.name}`;
      }
      const wsForUpdate = target.kind === "inbox" ? undefined : { workspace: target.project.workspace };

      if (isNoteMode) {
        const prev = new Map<string, string | null>();
        for (const n of allNotes) {
          if (noteIds.includes(n.id)) prev.set(n.id, n.project_id);
        }
        try {
          await Promise.all(noteIds.map((id) => updateNote(id, { project_id: newProjectId, ...(wsForUpdate || {}) })));
          pushRecentDestination(recentId);
          toast.success(newProjectId ? `Note assigned to ${breadcrumb}` : "Note set to General", {
            action: {
              label: "Undo",
              onClick: () => {
                noteIds.forEach((id) => {
                  const before = prev.get(id) ?? null;
                  updateNote(id, { project_id: before });
                });
              },
            },
            duration: 5000,
          });
        } catch (e) {
          console.error(e);
          toast.error("Failed to assign note");
        }
        onClose();
        return;
      }

      const prev = new Map<string, string | null>();
      for (const t of allTasks) {
        if (taskIds.includes(t.id)) prev.set(t.id, t.project_id);
      }
      try {
        await Promise.all(taskIds.map((id) => updateTask(id, { project_id: newProjectId, ...(wsForUpdate || {}) })));
        pushRecentDestination(recentId);
        toast.success(`Task moved to ${breadcrumb}`, {
          action: {
            label: "Undo",
            onClick: () => {
              taskIds.forEach((id) => {
                const before = prev.get(id) ?? null;
                updateTask(id, { project_id: before });
              });
            },
          },
          duration: 5000,
        });
      } catch (e) {
        console.error(e);
        toast.error("Failed to move task");
      }
      onClose();
    },
    [taskIds, noteIds, isNoteMode, allTasks, allNotes, updateTask, updateNote, customWorkspaces, onClose],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Backspace" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setQuery("");
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) => (selectableRows.length === 0 ? 0 : (i + 1) % selectableRows.length));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) => (selectableRows.length === 0 ? 0 : (i - 1 + selectableRows.length) % selectableRows.length));
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        const target = selectableRows[activeIndex];
        if (target) void performMove(target);
        return;
      }
    },
    [selectableRows, activeIndex, performMove],
  );

  let selectableIdx = -1;

  // Surface the current project so the user knows where they're moving/assigning FROM.
  const currentProjectId = useMemo<string | null>(() => {
    if (isNoteMode) {
      const n = allNotes.find((x) => x.id === noteIds[0]);
      return n?.project_id ?? null;
    }
    if (taskIds.length === 0) return null;
    const t = allTasks.find((x) => x.id === taskIds[0]);
    return t?.project_id ?? null;
  }, [isNoteMode, noteIds, taskIds, allNotes, allTasks]);

  const body = (
    <div onKeyDown={handleKeyDown} className="flex flex-col h-full">
      {/* Search input */}
      <div className="p-3 border-b border-border shrink-0">
        <div className="flex items-center gap-2 px-3 h-10 rounded-lg border border-border bg-muted/40 transition-colors focus-within:bg-background focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30 focus-within:ring-offset-0">
          <Search className="h-4 w-4 text-muted-foreground shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setActiveIndex(0); }}
            placeholder={isNoteMode ? "Assign to project..." : "Move to..."}
            className="flex-1 bg-transparent outline-none text-sm placeholder:text-muted-foreground"
            aria-label="Search projects"
          />
          <button
            type="button"
            aria-label={query ? "Clear search" : "Close"}
            onClick={() => {
              if (query) {
                setQuery("");
                setActiveIndex(0);
                inputRef.current?.focus();
              } else {
                onClose();
              }
            }}
            className="inline-flex items-center justify-center h-6 w-6 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>



      <div ref={listRef} className={cn("overflow-y-auto py-1", isMobile ? "flex-1 min-h-0" : "max-h-[420px]")} role="listbox" aria-activedescendant={`mtp-row-${activeIndex}`}>
        {selectableRows.length === 0 && query ? (
          <div className="px-4 py-8 text-center text-sm text-muted-foreground">
            No project matches "{query}".
          </div>
        ) : (
          rows.map((row) => {
            if (row.kind === "header") {
              return (
                <div key={row.key} className="sotas-section-heading">
                  {row.key === "h-recent" && <Clock className="h-3 w-3" />}
                  {row.icon === "work" && <Briefcase className="h-3 w-3" />}
                  {row.icon === "personal" && <Home className="h-3 w-3" />}
                  {row.icon === "custom" && (
                    <span className="text-[10px]" style={{ color: row.customColor }}>{row.customIcon}</span>
                  )}
                  {row.label}
                </div>
              );
            }
            selectableIdx += 1;
            const idx = selectableIdx;
            const isActive = idx === activeIndex;
            const isCurrent =
              row.kind === "inbox"
                ? currentProjectId === null
                : row.project.id === currentProjectId;
            const indent =
              row.kind === "subproject" && !row.isRecent ? "ml-[20px]" : "";

            const handleEnter = () => setActiveIndex(idx);
            const handleClick = () => void performMove(row);

            const commonProps = {
              id: `mtp-row-${idx}`,
              "data-row-index": idx,
              "data-selected": isActive || undefined,
              role: "option" as const,
              "aria-selected": isActive,
              className: cn("sotas-row relative", indent),
              onMouseEnter: handleEnter,
              onClick: handleClick,
            };

            const CurrentMarker = isCurrent ? (
              <>
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1 bottom-1 w-[2px] rounded-r bg-primary"
                />
                <span className="ml-1 inline-flex items-center text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-primary-soft text-primary">
                  current
                </span>
              </>
            ) : null;

            const SelectedKbd = isActive ? (
              <kbd className="sotas-kbd hidden sm:inline-flex">↩</kbd>
            ) : null;

            if (row.kind === "inbox") {
              return (
                <div key={row.key} {...commonProps}>
                  {CurrentMarker}
                  <Inbox className="h-4 w-4 text-muted-foreground" />
                  <span className="flex-1">{isNoteMode ? "General (no project)" : "Keep in Inbox"}</span>
                  <span className="text-xs text-muted-foreground/70">no project</span>
                  {SelectedKbd}
                </div>
              );
            }

            const p = row.project;
            const isClient = row.kind === "client";
            return (
              <div key={row.key} {...commonProps}>
                {CurrentMarker}
                {isClient && !row.isRecent ? (
                  <Folder className="h-4 w-4 text-muted-foreground" style={{ color: p.color }} />
                ) : (
                  <FolderInitial name={p.name} />
                )}
                <div className="flex-1 min-w-0 flex flex-col">
                  <span className={cn("truncate", isClient && "font-semibold")}>
                    <HighlightedText text={p.name} query={query} />
                  </span>
                  {row.isRecent && row.breadcrumb && (
                    <span className="text-[11px] text-muted-foreground truncate">{row.breadcrumb}</span>
                  )}
                </div>
                {SelectedKbd}
              </div>
            );
          })
        )}
      </div>

      {/* Footer — keyboard hints, hidden on touch where they aren't useful */}
      <div className="hidden sm:flex items-center gap-3 px-3 py-1.5 border-t border-border bg-secondary/50 text-[10px] text-muted-foreground shrink-0">
        <span className="flex items-center gap-1.5">
          <span className="flex items-center gap-0.5"><kbd className="sotas-kbd">↑</kbd><kbd className="sotas-kbd">↓</kbd></span> Navigate
        </span>
        <span className="flex items-center gap-1.5"><kbd className="sotas-kbd">↩</kbd> Select</span>
        <span className="flex items-center gap-1.5 ml-auto"><kbd className="sotas-kbd">Esc</kbd> Close</span>
      </div>
    </div>
  );

  if (isMobile) {
    return (
      <BottomSheet
        open={isOpen}
        onOpenChange={(o) => { if (!o) onClose(); }}
        title={isNoteMode ? "Assign to project" : "Move to"}
        heightFraction={0.85}
        ariaLabel={isNoteMode ? "Assign note to project" : "Move task to project"}
      >
        {body}
      </BottomSheet>
    );
  }

  return (
    <DialogPrimitive.Root open={isOpen} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/60 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          aria-label={isNoteMode ? "Assign note to project" : "Move task to project"}
          className="fixed left-[50%] top-[50%] z-50 translate-x-[-50%] translate-y-[-50%] bg-background border border-border shadow-lg p-0 gap-0 max-w-[440px] w-[440px] overflow-hidden rounded-lg data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95"
        >
          <DialogPrimitive.Title className="sr-only">{isNoteMode ? "Assign note to project" : "Move task to project"}</DialogPrimitive.Title>
          {body}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export function MoveToPickerMount() {
  const [state, setState] = useState<{ open: boolean; taskIds: string[]; noteIds: string[] }>({ open: false, taskIds: [], noteIds: [] });
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail as { taskIds?: string[]; noteIds?: string[] } | undefined;
      const tIds = detail?.taskIds ?? [];
      const nIds = detail?.noteIds ?? [];
      if (tIds.length === 0 && nIds.length === 0) return;
      setState({ open: true, taskIds: tIds, noteIds: nIds });
    };
    window.addEventListener("sotas:open-move-picker", handler);
    return () => window.removeEventListener("sotas:open-move-picker", handler);
  }, []);
  return (
    <MoveToPicker
      taskIds={state.taskIds}
      noteIds={state.noteIds}
      isOpen={state.open}
      onClose={() => setState((s) => ({ ...s, open: false }))}
    />
  );
}
