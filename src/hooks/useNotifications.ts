import { useCallback, useEffect } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type NotificationKind =
  | "task_assigned"
  | "task_completed"
  | "task_comment"
  | string;

export interface AppNotification {
  id: string;
  user_id: string;
  kind: NotificationKind;
  title: string;
  body: string | null;
  metadata: Record<string, any>;
  read_at: string | null;
  created_at: string;
}

const KEY = "user_notifications";

export function useNotifications(userId: string | null) {
  const qc = useQueryClient();

  const { data: notifications = [], isLoading } = useQuery({
    queryKey: [KEY, userId],
    enabled: !!userId,
    staleTime: 30_000,
    queryFn: async (): Promise<AppNotification[]> => {
      const { data, error } = await supabase
        .from("user_notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as AppNotification[];
    },
  });

  // Realtime — live updates of new notifications
  useEffect(() => {
    if (!userId) return;
    const ch = supabase
      .channel(`notif-${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "user_notifications", filter: `user_id=eq.${userId}` },
        () => qc.invalidateQueries({ queryKey: [KEY, userId] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [userId, qc]);

  const markRead = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("user_notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [KEY, userId] }),
  });

  const markAllRead = useMutation({
    mutationFn: async () => {
      if (!userId) return;
      const { error } = await supabase
        .from("user_notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("user_id", userId)
        .is("read_at", null);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [KEY, userId] }),
  });

  const dismiss = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("user_notifications").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [KEY, userId] }),
  });

  const dismissAll = useMutation({
    mutationFn: async () => {
      if (!userId) return;
      const { error } = await supabase.from("user_notifications").delete().eq("user_id", userId);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [KEY, userId] }),
  });

  const unreadCount = notifications.filter((n) => !n.read_at).length;

  return {
    notifications,
    unreadCount,
    loading: isLoading,
    markRead: useCallback((id: string) => markRead.mutateAsync(id), [markRead]),
    markAllRead: useCallback(() => markAllRead.mutateAsync(), [markAllRead]),
    dismiss: useCallback((id: string) => dismiss.mutateAsync(id), [dismiss]),
    dismissAll: useCallback(() => dismissAll.mutateAsync(), [dismissAll]),
  };
}
