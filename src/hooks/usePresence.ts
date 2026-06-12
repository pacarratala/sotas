import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface PresenceUser {
  user_id: string;
  display_name?: string | null;
  avatar_url?: string | null;
  online_at: string;
}

/**
 * Lightweight Supabase Realtime presence hook.
 * - Joins `channelKey` and tracks `me` as soon as the channel subscribes.
 * - Returns the deduped set of online users.
 *
 * Pass `enabled = false` (or a null channelKey / me) to skip subscription.
 */
export function usePresence(
  channelKey: string | null,
  me: PresenceUser | null,
  enabled: boolean = true,
) {
  const [users, setUsers] = useState<PresenceUser[]>([]);

  useEffect(() => {
    if (!enabled || !channelKey || !me?.user_id) {
      setUsers([]);
      return;
    }
    const channel = supabase.channel(channelKey, {
      config: { presence: { key: me.user_id } },
    });

    channel
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState() as Record<string, PresenceUser[]>;
        const flat: PresenceUser[] = [];
        const seen = new Set<string>();
        for (const arr of Object.values(state)) {
          for (const p of arr) {
            if (!p?.user_id || seen.has(p.user_id)) continue;
            seen.add(p.user_id);
            flat.push(p);
          }
        }
        setUsers(flat);
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({ ...me, online_at: new Date().toISOString() });
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelKey, me?.user_id, enabled]);

  return users;
}
