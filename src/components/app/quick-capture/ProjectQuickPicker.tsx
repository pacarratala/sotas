import { useEffect, useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useProjects, type Project } from "@/hooks/useProjects";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";

const LAST_PROJECT_KEY = "quick_capture_last_project";

export function useLastProjectId(): [string | null, (id: string | null) => void] {
  const [value, setValue] = useState<string | null>(() => {
    try { return localStorage.getItem(LAST_PROJECT_KEY); } catch { return null; }
  });
  const set = (id: string | null) => {
    setValue(id);
    try {
      if (id) localStorage.setItem(LAST_PROJECT_KEY, id);
      else localStorage.removeItem(LAST_PROJECT_KEY);
    } catch { /* ignore */ }
  };
  return [value, set];
}

export function ProjectQuickPicker({
  value, onChange, placeholder = "No project",
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  placeholder?: string;
}) {
  const { user } = useAuth();
  const { projects } = useProjects(user?.id ?? null);
  const [open, setOpen] = useState(false);
  const [, setLast] = useLastProjectId();

  // Folders (kind=folder via parent_id present) hold tasks; show only those.
  const folders = projects.filter((p) => p.parent_id !== null);
  const selected = projects.find((p: Project) => p.id === value) ?? null;

  // Pre-select last used on first open if no value
  useEffect(() => {
    if (value) return;
    try {
      const last = localStorage.getItem(LAST_PROJECT_KEY);
      if (last && projects.some((p) => p.id === last)) onChange(last);
    } catch { /* ignore */ }
  }, [projects, value, onChange]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex items-center gap-1.5 h-7 px-2 rounded-md border border-border bg-background text-xs hover:bg-muted transition-colors",
            !selected && "text-muted-foreground"
          )}
        >
          {selected ? (
            <>
              <span className="h-2 w-2 rounded-full" style={{ background: selected.color }} />
              <span className="truncate max-w-[120px]">{selected.name}</span>
            </>
          ) : (
            <span>{placeholder}</span>
          )}
          <ChevronsUpDown className="h-3 w-3 opacity-60" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[240px] p-0" align="end">
        <Command>
          <CommandInput placeholder="Search project…" className="h-8" />
          <CommandList>
            <CommandEmpty>No project found.</CommandEmpty>
            <CommandGroup>
              <CommandItem
                onSelect={() => { onChange(null); setLast(null); setOpen(false); }}
                className="text-xs"
              >
                <Check className={cn("mr-2 h-3 w-3", !value ? "opacity-100" : "opacity-0")} />
                No project
              </CommandItem>
              {folders.map((p) => (
                <CommandItem
                  key={p.id}
                  value={p.name}
                  onSelect={() => { onChange(p.id); setLast(p.id); setOpen(false); }}
                  className="text-xs"
                >
                  <Check className={cn("mr-2 h-3 w-3", value === p.id ? "opacity-100" : "opacity-0")} />
                  <span className="h-2 w-2 rounded-full mr-1.5" style={{ background: p.color }} />
                  <span className="truncate">{p.name}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
