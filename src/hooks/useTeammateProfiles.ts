import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface TeammateProfile {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
}

/**
 * Batched, cached resolver for teammate profiles by uuid list.
 * Uses the `get_teammate_profiles` RPC which is restricted to current user
 * + people sharing at least one team with them.
 */
export function useTeammateProfiles(ids: (string | null | undefined)[]) {
  const uniq = Array.from(new Set(ids.filter(Boolean) as string[])).sort();
  return useQuery({
    queryKey: ["teammate_profiles", uniq.join(",")],
    enabled: uniq.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Record<string, TeammateProfile>> => {
      const { data, error } = await (supabase.rpc as any)("get_teammate_profiles", {
        _ids: uniq,
      });
      if (error) throw error;
      const out: Record<string, TeammateProfile> = {};
      for (const p of (data ?? []) as TeammateProfile[]) out[p.id] = p;
      return out;
    },
  });
}

/** Single-id convenience wrapper. */
export function useTeammateProfile(id: string | null | undefined) {
  const { data } = useTeammateProfiles(id ? [id] : []);
  return id ? data?.[id] ?? null : null;
}
