-- Restrict roadmap_votes SELECT to current user's own votes; expose aggregate counts via SECURITY DEFINER RPC.
DROP POLICY IF EXISTS votes_select_authenticated ON public.roadmap_votes;

CREATE POLICY votes_select_own
ON public.roadmap_votes
FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.get_roadmap_vote_counts()
RETURNS TABLE(item_id uuid, vote_count bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT item_id, COUNT(*)::bigint AS vote_count
  FROM public.roadmap_votes
  GROUP BY item_id;
$$;

GRANT EXECUTE ON FUNCTION public.get_roadmap_vote_counts() TO anon, authenticated;