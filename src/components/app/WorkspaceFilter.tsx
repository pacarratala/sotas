import { Briefcase, Home, MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { useWorkspace, type Workspace, type CustomWorkspace } from "@/hooks/useWorkspace";
import { resolveWsIcon } from "@/lib/workspaceIcons";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";

export { type Workspace } from "@/hooks/useWorkspace";

const MAX_VISIBLE = 4;

type SystemId = "work" | "personal";
const SYSTEM_META: Record<SystemId, { label: string; icon: typeof Briefcase }> = {
  work: { label: "Work", icon: Briefcase },
  personal: { label: "Personal", icon: Home },
};

function ToggleButton({
  active,
  onClick,
  children,
  title,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      className={cn(
        "inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[11px] font-medium transition-colors max-w-[140px]",
        active
          ? "bg-background text-foreground shadow-sm"
          : "text-muted-foreground hover:text-foreground"
      )}
    >
      {children}
    </button>
  );
}

export function WorkspaceFilter() {
  const {
    workspace: value,
    setWorkspace: onChange,
    pinnedWorkspaces,
    customWorkspaces,
  } = useWorkspace();

  // Build the ordered list of pinned entries with their render data
  type Entry =
    | { kind: "system"; id: SystemId }
    | { kind: "custom"; ws: CustomWorkspace };

  const entries: Entry[] = pinnedWorkspaces
    .map<Entry | null>((id) => {
      if (id === "work" || id === "personal") return { kind: "system", id };
      const ws = customWorkspaces.find((w) => w.id === id);
      return ws ? { kind: "custom", ws } : null;
    })
    .filter((e): e is Entry => e !== null);

  const visible = entries.slice(0, MAX_VISIBLE);
  const overflow = entries.slice(MAX_VISIBLE);

  const renderEntry = (entry: Entry) => {
    if (entry.kind === "system") {
      const meta = SYSTEM_META[entry.id];
      const Icon = meta.icon;
      return (
        <ToggleButton
          key={entry.id}
          active={value === entry.id}
          onClick={() => onChange(entry.id)}
          title={meta.label}
        >
          <Icon className="h-3 w-3 shrink-0" />
          <span className="truncate">{meta.label}</span>
        </ToggleButton>
      );
    }
    const ws = entry.ws;
    const Icon = resolveWsIcon(ws.icon);
    return (
      <ToggleButton
        key={ws.id}
        active={value === ws.id}
        onClick={() => onChange(ws.id)}
        title={ws.name}
      >
        <Icon aria-hidden className="h-3 w-3 shrink-0" />
        <span className="truncate">{ws.name}</span>
      </ToggleButton>
    );
  };

  return (
    <div className="inline-flex items-center rounded-md border border-border bg-muted/40 p-0.5 gap-0.5">
      {visible.map(renderEntry)}

      {overflow.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              className="inline-flex items-center justify-center h-5 w-5 rounded-[4px] text-muted-foreground hover:text-foreground hover:bg-background/60 transition-colors"
              title={`${overflow.length} more workspace${overflow.length === 1 ? "" : "s"}`}
              aria-label="More workspaces"
            >
              <MoreHorizontal className="h-3 w-3" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-52">
            {overflow.map((entry) => {
              if (entry.kind === "system") {
                const meta = SYSTEM_META[entry.id];
                const Icon = meta.icon;
                return (
                  <DropdownMenuItem
                    key={entry.id}
                    onClick={() => onChange(entry.id)}
                    className="gap-2"
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{meta.label}</span>
                  </DropdownMenuItem>
                );
              }
              const ws = entry.ws;
              const Icon = resolveWsIcon(ws.icon);
              return (
                <DropdownMenuItem
                  key={ws.id}
                  onClick={() => onChange(ws.id)}
                  className="gap-2"
                >
                  <Icon aria-hidden className="h-3.5 w-3.5" />
                  <span className="truncate">{ws.name}</span>
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      <button
        onClick={() => onChange("all")}
        className={cn(
          "px-2 py-0.5 rounded-[4px] text-[11px] font-medium transition-colors",
          value === "all"
            ? "bg-background text-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground"
        )}
      >
        All
      </button>
    </div>
  );
}
