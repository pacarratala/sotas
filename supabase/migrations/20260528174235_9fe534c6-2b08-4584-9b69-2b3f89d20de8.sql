
-- 1. Tighten profiles teammate exposure: replace broad teammate SELECT policy with a
--    security-definer RPC that returns only safe public columns (display_name, avatar_url).
DROP POLICY IF EXISTS profiles_select_teammates ON public.profiles;

CREATE OR REPLACE FUNCTION public.get_teammate_profiles(_ids uuid[])
RETURNS TABLE(id uuid, display_name text, avatar_url text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.display_name, p.avatar_url
  FROM public.profiles p
  WHERE p.id = ANY(_ids)
    AND (
      p.id = auth.uid()
      OR EXISTS (
        SELECT 1
        FROM public.team_members tm1
        JOIN public.team_members tm2 ON tm1.team_id = tm2.team_id
        WHERE tm1.user_id = auth.uid() AND tm2.user_id = p.id
      )
    );
$$;

GRANT EXECUTE ON FUNCTION public.get_teammate_profiles(uuid[]) TO authenticated;

-- 2. Restrict roadmap_votes SELECT to authenticated only (hide voter user_ids from anon enumeration).
DROP POLICY IF EXISTS votes_select_all ON public.roadmap_votes;
CREATE POLICY votes_select_authenticated
ON public.roadmap_votes
FOR SELECT
TO authenticated
USING (true);
