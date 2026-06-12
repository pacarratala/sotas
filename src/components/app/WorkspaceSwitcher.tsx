import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronDown, Home, Plus, Settings, Briefcase, LayoutGrid, FolderPlus, MoreHorizontal, Trash2, Pin, PinOff } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "@/components/ui/context-menu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { useTeams, type Team } from "@/hooks/useTeams";
import { useTeamMembers } from "@/hooks/useTeams";
import { useWorkspace, type CustomWorkspace } from "@/hooks/useWorkspace";
import { useSettings } from "@/hooks/useSettings";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { WS_ICONS, WS_ICON_MAP, resolveWsIcon, type WsIconKey } from "@/lib/workspaceIcons";

const WS_COLORS = [
  "#5A8CB9", "#7C3AED", "#10B981", "#F59E0B", "#EF4444",
  "#EC4899", "#06B6D4", "#8B5CF6", "#84CC16", "#64748B",
];

/** Deterministic color from a string — used for team avatar background. */
function colorFromName(name: string, fallback?: string): string {
  if (fallback) return fallback;
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return `hsl(${h}, 55%, 55%)`;
}

function TeamAvatar({ team, size = 24 }: { team: Team; size?: number }) {
  const bg = colorFromName(team.name, team.color);
  return (
    <span
      className="inline-flex items-center justify-center rounded-md font-semibold text-white shrink-0"
      style={{ width: size, height: size, backgroundColor: bg, fontSize: size * 0.5 }}
    >
      {team.name[0]?.toUpperCase()}
    </span>
  );
}

function WorkspaceIcon({ kind, size = 24 }: { kind: "personal" | "work" | "all"; size?: number }) {
  const Icon = kind === "work" ? Briefcase : kind === "all" ? LayoutGrid : Home;
  const bg =
    kind === "work" ? "bg-primary/15 text-primary"
    : kind === "all" ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
    : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400";
  return (
    <span
      className={cn("inline-flex items-center justify-center rounded-md shrink-0", bg)}
      style={{ width: size, height: size }}
    >
      <Icon style={{ width: size * 0.55, height: size * 0.55 }} />
    </span>
  );
}

function CustomWsIcon({ ws, size = 24 }: { ws: CustomWorkspace; size?: number }) {
  const Icon = resolveWsIcon(ws.icon);
  return (
    <span
      className="inline-flex items-center justify-center rounded-md shrink-0"
      style={{ width: size, height: size, backgroundColor: `${ws.color}26`, color: ws.color }}
    >
      <Icon style={{ width: size * 0.55, height: size * 0.55 }} />
    </span>
  );
}

export function WorkspaceSwitcher({ collapsed = false }: { collapsed?: boolean }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { teams, createTeam } = useTeams(user?.id ?? null);
  const {
    workspace, activeTeamId, setActive, setWorkspace,
    customWorkspaces, createWorkspace, deleteWorkspace,
    pinnedWorkspaces, isPinned, pinWorkspace, unpinWorkspace,
  } = useWorkspace();
  const { defaultWorkspace } = useSettings();
  const systemOrder = (defaultWorkspace === "personal"
    ? ["personal", "work", "all"]
    : ["work", "personal", "all"]) as ("personal" | "work" | "all")[];

  const [open, setOpen] = useState(false);
  const [createTeamOpen, setCreateTeamOpen] = useState(false);
  const [newTeamName, setNewTeamName] = useState("");

  // Custom workspace creation
  const [createWsOpen, setCreateWsOpen] = useState(false);
  const [wsName, setWsName] = useState("");
  const [wsDesc, setWsDesc] = useState("");
  const [wsIcon, setWsIcon] = useState<WsIconKey>(WS_ICONS[0]);
  const [wsColor, setWsColor] = useState(WS_COLORS[0]);
  const [showAllIcons, setShowAllIcons] = useState(false);

  const activeTeam = useMemo(
    () => teams.find((t) => t.id === activeTeamId) ?? null,
    [teams, activeTeamId],
  );
  const activeCustom = useMemo(
    () => customWorkspaces.find((w) => w.id === workspace) ?? null,
    [customWorkspaces, workspace],
  );

  const label = activeTeam
    ? activeTeam.name
    : activeCustom
      ? activeCustom.name
      : workspace === "work" ? "Work" : workspace === "all" ? "All workspaces" : "Personal";

  const triggerIcon = activeTeam
    ? <TeamAvatar team={activeTeam} size={20} />
    : activeCustom
      ? <CustomWsIcon ws={activeCustom} size={20} />
      : <WorkspaceIcon kind={(workspace === "work" || workspace === "all") ? workspace : "personal"} size={20} />;

  const handleCreateTeam = async () => {
    const n = newTeamName.trim();
    if (!n) return;
    try {
      const t = await createTeam(n);
      toast.success(`Team "${t.name}" created`);
      setNewTeamName("");
      setCreateTeamOpen(false);
      setActive(t.id);
      navigate(`/teams?team=${t.id}`);
    } catch (e: any) {
      toast.error(e?.message ?? "Could not create team");
    }
  };

  const resetWsForm = () => {
    setWsName(""); setWsDesc(""); setWsIcon(WS_ICONS[0]); setWsColor(WS_COLORS[0]); setShowAllIcons(false);
  };

  const handleCreateWorkspace = () => {
    const name = wsName.trim();
    if (!name) return;
    const ws = createWorkspace({ name, description: wsDesc, icon: wsIcon, color: wsColor });
    toast.success(`Workspace "${ws.name}" created`);
    setActive("personal");
    setWorkspace(ws.id);
    setCreateWsOpen(false);
    resetWsForm();
  };

  const handleDeleteWorkspace = (ws: CustomWorkspace) => {
    if (!confirm(`Delete workspace "${ws.name}"? Tasks and projects inside it will become unassigned.`)) return;
    deleteWorkspace(ws.id);
    toast.success(`Workspace "${ws.name}" deleted`);
  };

  if (collapsed) {
    return (
      <button
        onClick={() => navigate("/teams")}
        className="mx-auto mt-2 flex h-8 w-8 items-center justify-center rounded-md hover:bg-sidebar-accent transition-colors"
        title={label}
        aria-label={`Workspace: ${label}`}
      >
        {activeTeam ? <TeamAvatar team={activeTeam} size={24} />
          : activeCustom ? <CustomWsIcon ws={activeCustom} size={24} />
          : <WorkspaceIcon kind={(workspace === "work" || workspace === "all") ? workspace : "personal"} size={24} />}
      </button>
    );
  }

  const pickWorkspace = (w: "personal" | "work" | "all") => {
    setActive("personal");
    setWorkspace(w);
    setOpen(false);
  };

  const pickCustom = (ws: CustomWorkspace) => {
    setActive("personal");
    setWorkspace(ws.id);
    setOpen(false);
  };

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            data-tour="workspace-switcher"
            className="group/sw flex h-9 w-full items-center gap-2 rounded-md px-2 py-1.5 transition-colors hover:bg-sidebar-accent/60"
            aria-label="Switch workspace"
          >
            {triggerIcon}
            <span className="flex-1 truncate text-left text-sm font-medium text-foreground">{label}</span>
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground transition-transform group-data-[state=open]/sw:rotate-180" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" sideOffset={6} className="w-[280px] p-1.5">
          <div className="px-2 pb-1 pt-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            System
          </div>
          {systemOrder.map((w) => {
            const active = !activeTeam && !activeCustom && workspace === w;
            const labelW = w === "work" ? "Work" : w === "all" ? "All workspaces" : "Personal";
            const canPin = w !== "all";
            const pinned = canPin && isPinned(w);
            const canUnpin = pinned && pinnedWorkspaces.length > 1;
            return (
              <div
                key={w}
                className={cn(
                  "group flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent cursor-pointer",
                  active && "bg-accent/60",
                )}
                onClick={() => pickWorkspace(w)}
              >
                <WorkspaceIcon kind={w} size={22} />
                <span className="flex-1 text-left">{labelW}</span>
                {canPin && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (pinned) {
                        if (canUnpin) unpinWorkspace(w);
                      } else {
                        pinWorkspace(w);
                      }
                    }}
                    className={cn(
                      "rounded p-0.5 hover:bg-muted transition-opacity",
                      pinned ? "opacity-70 hover:opacity-100" : "opacity-0 group-hover:opacity-100",
                      pinned && !canUnpin && "cursor-not-allowed opacity-40 hover:opacity-40",
                    )}
                    title={pinned ? (canUnpin ? "Unpin from top bar" : "At least one workspace must stay pinned") : "Pin to top bar"}
                    aria-label={pinned ? "Unpin from top bar" : "Pin to top bar"}
                  >
                    {pinned ? <Pin className="h-3.5 w-3.5 text-primary" /> : <PinOff className="h-3.5 w-3.5 text-muted-foreground" />}
                  </button>
                )}
              </div>

            );
          })}

          {customWorkspaces.length > 0 && (
            <>
              <div className="my-1 h-px bg-border" />
              <div className="px-2 pb-1 pt-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Custom workspaces
              </div>
              {customWorkspaces.map((ws) => {
                const active = !activeTeam && workspace === ws.id;
                const pinned = isPinned(ws.id);
                const canUnpin = pinned && pinnedWorkspaces.length > 1;
                return (
                  <ContextMenu key={ws.id}>
                    <ContextMenuTrigger asChild>
                      <div
                        className={cn(
                          "group flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent cursor-pointer",
                          active && "bg-accent/60",
                        )}
                        onClick={() => pickCustom(ws)}
                      >
                        <CustomWsIcon ws={ws} size={22} />
                        <span className="flex-1 truncate text-left">{ws.name}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (pinned) {
                              if (canUnpin) unpinWorkspace(ws.id);
                            } else {
                              pinWorkspace(ws.id);
                            }
                          }}
                          className={cn(
                            "rounded p-0.5 hover:bg-muted transition-opacity",
                            pinned ? "opacity-70 hover:opacity-100" : "opacity-0 group-hover:opacity-100",
                            pinned && !canUnpin && "cursor-not-allowed opacity-40 hover:opacity-40",
                          )}
                          title={pinned ? (canUnpin ? "Unpin from top bar" : "At least one workspace must stay pinned") : "Pin to top bar"}
                          aria-label={pinned ? "Unpin from top bar" : "Pin to top bar"}
                        >
                          {pinned ? <Pin className="h-3.5 w-3.5 text-primary" /> : <PinOff className="h-3.5 w-3.5 text-muted-foreground" />}
                        </button>
                        <button

                          type="button"
                          onClick={(e) => { e.stopPropagation(); handleDeleteWorkspace(ws); }}
                          className="opacity-0 group-hover:opacity-100 rounded p-0.5 hover:bg-muted"
                          aria-label={`Delete ${ws.name}`}
                          title="Delete workspace"
                        >
                          <MoreHorizontal className="h-3.5 w-3.5 text-muted-foreground" />
                        </button>
                      </div>
                    </ContextMenuTrigger>
                    <ContextMenuContent>
                      <ContextMenuItem
                        className="text-destructive focus:text-destructive"
                        onClick={() => handleDeleteWorkspace(ws)}
                      >
                        <Trash2 className="h-4 w-4 mr-2" />
                        Delete workspace
                      </ContextMenuItem>
                    </ContextMenuContent>
                  </ContextMenu>
                );
              })}
            </>
          )}


          <div className="my-1 h-px bg-border" />
          <button
            onClick={() => { setOpen(false); setCreateWsOpen(true); }}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent"
          >
            <FolderPlus className="h-4 w-4 text-muted-foreground" />
            <span>Create a workspace</span>
          </button>

          <div className="my-1 h-px bg-border" />
          <div className="px-2 pb-1 pt-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Teams
          </div>

          {teams.length === 0 ? (
            <div className="px-2 py-1.5 text-xs italic text-muted-foreground">No teams yet</div>
          ) : (
            [...teams]
              .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }))
              .map((t) => (
                <TeamRow
                  key={t.id}
                  team={t}
                  active={activeTeamId === t.id}
                  onPick={() => {
                    setActive(t.id);
                    setOpen(false);
                  }}
                />
              ))
          )}

          <div className="my-1 h-px bg-border" />

          <button
            onClick={() => { setOpen(false); setCreateTeamOpen(true); }}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent"
          >
            <Plus className="h-4 w-4 text-muted-foreground" />
            <span>Create a team</span>
          </button>
          <button
            onClick={() => { setOpen(false); navigate("/teams"); }}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent"
          >
            <Settings className="h-4 w-4 text-muted-foreground" />
            <span>Manage teams</span>
          </button>
        </PopoverContent>
      </Popover>

      {/* Create team modal */}
      <Dialog open={createTeamOpen} onOpenChange={setCreateTeamOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create a team</DialogTitle>
            <DialogDescription>You'll be the owner. Invite teammates afterwards.</DialogDescription>
          </DialogHeader>
          <Input
            autoFocus
            placeholder="e.g. Acme Marketing"
            value={newTeamName}
            onChange={(e) => setNewTeamName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleCreateTeam()}
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setCreateTeamOpen(false)}>Cancel</Button>
            <Button onClick={handleCreateTeam} className="btn-sotas" disabled={!newTeamName.trim()}>
              Create team
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create workspace modal */}
      <Dialog open={createWsOpen} onOpenChange={(o) => { setCreateWsOpen(o); if (!o) resetWsForm(); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create a workspace</DialogTitle>
            <DialogDescription>
              A workspace is a separate space for projects and tasks.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="ws-name">Workspace name</Label>
              <Input
                id="ws-name"
                autoFocus
                placeholder="e.g. Side Projects"
                value={wsName}
                onChange={(e) => setWsName(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleCreateWorkspace(); } }}
                maxLength={60}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ws-desc">Description <span className="text-muted-foreground">(optional)</span></Label>
              <Textarea
                id="ws-desc"
                placeholder="What's this workspace for?"
                value={wsDesc}
                onChange={(e) => setWsDesc(e.target.value)}
                rows={2}
                maxLength={200}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Icon</Label>
              <div className="flex flex-wrap gap-2">
                {(showAllIcons ? WS_ICONS : WS_ICONS.slice(0, 10)).map((i) => {
                  const Icon = WS_ICON_MAP[i];
                  const selected = wsIcon === i;
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setWsIcon(i)}
                      className={cn(
                        "h-9 w-9 rounded-md border flex items-center justify-center hover:bg-accent transition-colors",
                        selected ? "border-primary ring-2 ring-primary/30" : "border-border",
                      )}
                      aria-label={`Icon ${i}`}
                      style={selected ? { color: wsColor } : undefined}
                    >
                      <Icon className="h-4 w-4" />
                    </button>
                  );
                })}
                {!showAllIcons && WS_ICONS.length > 10 && (
                  <button
                    type="button"
                    onClick={() => setShowAllIcons(true)}
                    className="h-9 px-2 rounded-md border border-dashed border-border text-xs text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
                  >
                    +{WS_ICONS.length - 10} more
                  </button>
                )}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Accent color</Label>
              <div className="flex flex-wrap gap-2">
                {WS_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setWsColor(c)}
                    className={cn(
                      "h-7 w-7 rounded-full border-2 transition-transform",
                      wsColor === c ? "border-foreground scale-110" : "border-transparent",
                    )}
                    style={{ backgroundColor: c }}
                    aria-label={`Color ${c}`}
                  />
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setCreateWsOpen(false)}>Cancel</Button>
            <Button onClick={handleCreateWorkspace} className="btn-sotas" disabled={!wsName.trim()}>
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function TeamRow({ team, active, onPick }: { team: Team; active: boolean; onPick: () => void }) {
  const { members } = useTeamMembers(team.id);
  return (
    <button
      onClick={onPick}
      className={cn(
        "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent",
        active && "bg-accent/60",
      )}
    >
      <TeamAvatar team={team} size={22} />
      <span className="flex-1 truncate text-left">
        {team.name}
        {members.length > 0 && (
          <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">
            · {members.length} {members.length === 1 ? "member" : "members"}
          </span>
        )}
      </span>
    </button>

  );
}
