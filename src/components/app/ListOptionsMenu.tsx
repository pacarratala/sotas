import { SlidersHorizontal, ArrowUpDown, ChevronRight, Check, Hash, Folder } from "lucide-react";
import { ActionTooltipButton } from "./ActionTooltipButton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/useAuth";
import { useProjects } from "@/hooks/useProjects";

export type SortKey = "manual" | "date" | "priority" | "title" | "created";

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "manual", label: "Manual" },
  { key: "date", label: "Date" },
  { key: "priority", label: "Priority" },
  { key: "title", label: "Title" },
  { key: "created", label: "Created" },
];

export function ListOptionsMenu({
  compact,
  onCompactChange,
  sort,
  onSortChange,
  showDone,
  onShowDoneChange,
  showArchived,
  onShowArchivedChange,
  projectFilter,
  onProjectFilterChange,
}: {
  compact: boolean;
  onCompactChange: (v: boolean) => void;
  sort: SortKey;
  onSortChange: (v: SortKey) => void;
  showDone?: boolean;
  onShowDoneChange?: (v: boolean) => void;
  showArchived?: boolean;
  onShowArchivedChange?: (v: boolean) => void;
  projectFilter?: string | null;
  onProjectFilterChange?: (id: string | null) => void;
}) {
  const { user } = useAuth();
  const { projects } = useProjects(user?.id ?? null);
  const folders = projects.filter((p) => !p.parent_id || true); // include all
  const selected = folders.find((p) => p.id === projectFilter);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <ActionTooltipButton
          label="List options"
          className="h-7 w-7 rounded-md flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <SlidersHorizontal className="h-4 w-4" />
        </ActionTooltipButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuItem
          onSelect={(e) => {
            e.preventDefault();
            onCompactChange(!compact);
          }}
          className="flex items-center justify-between gap-2"
        >
          <span>Compact view</span>
          <Switch checked={compact} onCheckedChange={onCompactChange} />
        </DropdownMenuItem>

        {onShowDoneChange && (
          <DropdownMenuItem
            onSelect={(e) => {
              e.preventDefault();
              onShowDoneChange(!showDone);
            }}
            className="flex items-center justify-between gap-2"
          >
            <span>Show Done</span>
            <Switch checked={!!showDone} onCheckedChange={onShowDoneChange} />
          </DropdownMenuItem>
        )}

        {onShowArchivedChange && (
          <DropdownMenuItem
            onSelect={(e) => {
              e.preventDefault();
              onShowArchivedChange(!showArchived);
            }}
            className="flex items-center justify-between gap-2"
          >
            <span>Show archived</span>
            <Switch checked={!!showArchived} onCheckedChange={onShowArchivedChange} />
          </DropdownMenuItem>
        )}

        <DropdownMenuSub>
          <DropdownMenuSubTrigger className="flex items-center gap-2">
            <ArrowUpDown className="h-4 w-4 text-muted-foreground" />
            <span className="flex-1">Sort By</span>
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            {SORT_OPTIONS.map((o) => (
              <DropdownMenuItem
                key={o.key}
                onSelect={() => onSortChange(o.key)}
                className="flex items-center justify-between"
              >
                <span>{o.label}</span>
                {sort === o.key && <Check className="h-3.5 w-3.5 text-primary" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>

        {onProjectFilterChange && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-[10px] uppercase tracking-wide text-muted-foreground font-medium">
              Filter By
            </DropdownMenuLabel>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger className="flex items-center gap-2">
                <Hash className="h-4 w-4 text-muted-foreground" />
                <span className="flex-1">Projects</span>
                <span className="text-xs text-muted-foreground truncate max-w-[80px]">
                  {selected?.name ?? "All"}
                </span>
                <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="max-h-72 overflow-y-auto">
                <DropdownMenuItem
                  onSelect={() => onProjectFilterChange(null)}
                  className="flex items-center justify-between"
                >
                  <span>All projects</span>
                  {!projectFilter && <Check className="h-3.5 w-3.5 text-primary" />}
                </DropdownMenuItem>
                {folders.length === 0 && (
                  <DropdownMenuItem disabled>No projects yet</DropdownMenuItem>
                )}
                {folders.map((p) => (
                  <DropdownMenuItem
                    key={p.id}
                    onSelect={() => onProjectFilterChange(p.id)}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="flex items-center gap-2 truncate">
                      {p.icon === "folder" ? <Folder className="h-3.5 w-3.5 text-muted-foreground shrink-0" strokeWidth={2} /> : <Hash className="h-3.5 w-3.5 text-muted-foreground shrink-0" strokeWidth={1.75} />}
                      <span className="truncate">{p.name}</span>
                    </span>
                    {projectFilter === p.id && <Check className="h-3.5 w-3.5 text-primary" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
