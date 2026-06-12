import { cn } from "@/lib/utils";
import { Hash, Folder, ChevronRight } from "lucide-react";
import type { Project } from "@/hooks/useProjects";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

export function buildProjectPath(projectId: string | null, projects: Project[]): Project[] {
  if (!projectId) return [];
  const path: Project[] = [];
  let current = projects.find((p) => p.id === projectId);
  while (current) {
    path.unshift(current);
    current = current.parent_id ? projects.find((p) => p.id === current!.parent_id) : undefined;
  }
  return path;
}

interface ProjectBreadcrumbProps {
  projectPath: Project[];
  onSegmentClick?: (project: Project) => void;
  className?: string;
}

export function ProjectBreadcrumb({ projectPath, onSegmentClick, className }: ProjectBreadcrumbProps) {
  if (projectPath.length === 0) return null;

  const fullPath = projectPath.map((p) => p.name).join(" / ");

  return (
    <TooltipProvider delayDuration={200}>
      <div
        className={cn(
          "inline-flex flex-wrap items-center bg-muted/60 rounded-lg px-1 py-0.5 gap-y-1 max-w-full min-w-0",
          className
        )}
      >
        {projectPath.map((p, idx) => {
          const isFolder = p.icon === "folder";
          const isLast = idx === projectPath.length - 1;
          const clickable = !!onSegmentClick;

          return (
            <span key={p.id} className="inline-flex items-center min-w-0 max-w-full">
              {idx > 0 && (
                <ChevronRight
                  className="h-3 w-3 mx-0.5 text-muted-foreground/40 shrink-0"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              )}
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => onSegmentClick?.(p)}
                    disabled={!clickable}
                    className={cn(
                      "inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[12px] font-medium transition-colors min-w-0 max-w-[40vw] sm:max-w-[200px]",
                      isLast
                        ? "text-foreground bg-background shadow-sm"
                        : "text-muted-foreground",
                      clickable && "hover:bg-background/80 hover:text-foreground cursor-pointer",
                      !clickable && "cursor-default"
                    )}
                  >
                    {isFolder ? (
                      <Folder className="h-3.5 w-3.5 text-muted-foreground shrink-0" strokeWidth={1.75} />
                    ) : (
                      <Hash className="h-3.5 w-3.5 text-muted-foreground shrink-0" strokeWidth={2} />
                    )}
                    <span className="truncate">{p.name}</span>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="text-xs max-w-[80vw] break-words">
                  {fullPath}
                </TooltipContent>
              </Tooltip>
            </span>
          );
        })}
      </div>
    </TooltipProvider>
  );
}
