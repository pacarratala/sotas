import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";

/** Shared hook that loads the user's profile and subscribes to realtime changes. */
export function useProfile(userId: string | null | undefined) {
  const [avatarSeed, setAvatarSeed] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const refresh = useCallback(() => {
    if (!userId) return;
    supabase
      .from("profiles")
      .select("avatar_url, display_name")
      .eq("id", userId)
      .single()
      .then(({ data }) => {
        setAvatarSeed(data?.avatar_url ?? null);
        setDisplayName(data?.display_name ?? null);
        setLoaded(true);
      });
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    refresh();

    const channel = supabase.channel(`profile-${userId}-${Date.now()}-${Math.random()}`);
    channel.on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "profiles",
        filter: `id=eq.${userId}`,
      },
      (payload) => {
        const row = payload.new as { avatar_url?: string; display_name?: string };
        setAvatarSeed(row.avatar_url ?? null);
        setDisplayName(row.display_name ?? null);
      }
    );
    channel.subscribe();
    channelRef.current = channel;

    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);


  return { avatarSeed, displayName, loaded, refresh };
}
