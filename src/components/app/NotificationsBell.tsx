import { useState } from "react";
import { Bell, Check, CheckCheck, MessageSquare, UserPlus, Trash2 } from "lucide-react";
import { formatDistanceToNowStrict } from "date-fns";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { useNotifications, type AppNotification } from "@/hooks/useNotifications";
import { useTaskDetail } from "@/hooks/useTaskDetail";
import { cn } from "@/lib/utils";

function iconFor(kind: string) {
  switch (kind) {
    case "task_assigned":
      return <UserPlus className="h-3.5 w-3.5" />;
    case "task_completed":
      return <Check className="h-3.5 w-3.5" />;
    case "task_comment":
      return <MessageSquare className="h-3.5 w-3.5" />;
    default:
      return <Bell className="h-3.5 w-3.5" />;
  }
}

export function NotificationsBell() {
  const { user } = useAuth();
  const { notifications, unreadCount, markRead, markAllRead, dismiss } = useNotifications(user?.id ?? null);
  const { openTask } = useTaskDetail();
  const [open, setOpen] = useState(false);

  const handleClick = async (n: AppNotification) => {
    if (!n.read_at) await markRead(n.id);
    const taskId = (n.metadata as any)?.task_id as string | undefined;
    if (taskId) {
      openTask(taskId);
      setOpen(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="relative h-8 w-8 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          aria-label={`Notifications${unreadCount > 0 ? ` — ${unreadCount} unread` : ""}`}
          title="Notifications"
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span
              className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-semibold leading-none flex items-center justify-center"
              aria-hidden
            >
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[360px] p-0">
        <div className="flex items-center justify-between px-3 py-2 border-b border-border">
          <h3 className="text-sm font-semibold">Notifications</h3>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs gap-1"
              onClick={() => markAllRead()}
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </Button>
          )}
        </div>
        <div className="max-h-[420px] overflow-y-auto">
          {notifications.length === 0 ? (
            <div className="px-3 py-10 text-center text-sm text-muted-foreground">
              You're all caught up.
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {notifications.map((n) => {
                const unread = !n.read_at;
                return (
                  <li
                    key={n.id}
                    className={cn(
                      "group flex gap-2 px-3 py-2.5 hover:bg-muted/40 transition-colors cursor-pointer",
                      unread && "bg-primary/5",
                    )}
                    onClick={() => handleClick(n)}
                  >
                    <div
                      className={cn(
                        "shrink-0 mt-0.5 h-6 w-6 rounded-full flex items-center justify-center",
                        unread ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground",
                      )}
                    >
                      {iconFor(n.kind)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium leading-snug">
                        {n.title}
                      </div>
                      {n.body && (
                        <div className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                          {n.body}
                        </div>
                      )}
                      <div className="text-[11px] text-muted-foreground mt-1">
                        {formatDistanceToNowStrict(new Date(n.created_at), { addSuffix: true })}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        dismiss(n.id);
                      }}
                      className="shrink-0 h-6 w-6 inline-flex items-center justify-center rounded-md text-muted-foreground opacity-0 group-hover:opacity-100 hover:bg-background hover:text-foreground transition"
                      title="Dismiss"
                      aria-label="Dismiss notification"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
