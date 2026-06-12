import { useMemo } from "react";
import { usePresence } from "@/hooks/usePresence";
import { useAuth } from "@/hooks/useAuth";
import { useCurrentUserDisplay } from "@/hooks/useCurrentUserDisplay";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** Shows mini-avatars of teammates currently viewing the same task. */
export function TaskViewers({ taskId }: { taskId: string | null | undefined }) {
  const { user } = useAuth();
  const { displayName, avatarSeed } = useCurrentUserDisplay();
  const me = useMemo(
    () =>
      user?.id
        ? {
            user_id: user.id,
            display_name: displayName,
            avatar_url: avatarSeed ?? null,
            online_at: new Date().toISOString(),
          }
        : null,
    [user?.id, displayName, avatarSeed],
  );

  const others = usePresence(taskId ? `task-viewers:${taskId}` : null, me).filter(
    (u) => u.user_id !== user?.id,
  );

  if (others.length === 0) return null;
  const shown = others.slice(0, 3);
  const extra = others.length - shown.length;
  return (
    <div className="flex items-center -space-x-1.5 mr-1" aria-label="Viewers">
      {shown.map((u) => (
        <Tooltip key={u.user_id}>
          <TooltipTrigger asChild>
            {u.avatar_url ? (
              <img
                src={u.avatar_url}
                alt=""
                className="h-5 w-5 rounded-full object-cover ring-2 ring-card"
              />
            ) : (
              <span className="h-5 w-5 rounded-full bg-primary/20 text-primary text-[10px] font-semibold flex items-center justify-center ring-2 ring-card">
                {(u.display_name ?? "?").slice(0, 1).toUpperCase()}
              </span>
            )}
          </TooltipTrigger>
          <TooltipContent side="bottom" className="text-[11px]">
            {u.display_name ?? "Teammate"} is viewing
          </TooltipContent>
        </Tooltip>
      ))}
      {extra > 0 && (
        <span className="h-5 min-w-[20px] px-1 rounded-full bg-muted text-[10px] font-semibold flex items-center justify-center ring-2 ring-card">
          +{extra}
        </span>
      )}
    </div>
  );
}
