import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/useAuth";
import { useTeammateProfile } from "@/hooks/useTeammateProfiles";
import { getDisplayNameFromAuthUser, getUserInitial } from "@/lib/userDisplay";
import { cn } from "@/lib/utils";

interface Props {
  assigneeId: string | null | undefined;
  size?: "sm" | "md";
  className?: string;
}

/**
 * Mini avatar for a task's `assignee_id`.
 * Falls back to current user's initial when assignee is unset.
 */
export function AssigneeAvatar({ assigneeId, size = "md", className }: Props) {
  const { user } = useAuth();
  const profile = useTeammateProfile(assigneeId ?? null);

  const isMe = !assigneeId || assigneeId === user?.id;
  const meName = getDisplayNameFromAuthUser(user);
  const name = isMe ? meName : profile?.display_name ?? "Teammate";
  const avatar = isMe ? null : profile?.avatar_url ?? null;
  const initial = isMe ? getUserInitial(meName) : (name?.[0] ?? "?").toUpperCase();

  const dim = size === "sm" ? "h-5 w-5 text-[10px]" : "h-7 w-7 text-[11px]";

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {avatar ? (
          <img
            src={avatar}
            alt=""
            className={cn("rounded-full object-cover ring-1 ring-border", dim, className)}
          />
        ) : (
          <span
            className={cn(
              "rounded-full inline-flex items-center justify-center font-semibold ring-1 ring-border",
              isMe
                ? "bg-primary-soft text-foreground/70"
                : "bg-primary/15 text-primary",
              dim,
              className,
            )}
          >
            {initial}
          </span>
        )}
      </TooltipTrigger>
      <TooltipContent side="top" className="text-[11px]">
        {isMe ? (meName ? `${meName} (you)` : "You") : name}
      </TooltipContent>
    </Tooltip>
  );
}
