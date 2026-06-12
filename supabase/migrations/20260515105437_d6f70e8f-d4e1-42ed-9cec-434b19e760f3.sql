-- Default owner_id to current auth user when omitted
ALTER TABLE public.teams ALTER COLUMN owner_id SET DEFAULT auth.uid();

-- Replace INSERT policy: any authenticated user can create a team for themselves
DROP POLICY IF EXISTS teams_insert_self ON public.teams;
CREATE POLICY teams_insert_self ON public.teams
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL AND auth.uid() = owner_id);

-- Replace SELECT policy: owner can always read their team, members too
DROP POLICY IF EXISTS teams_select_member ON public.teams;
CREATE POLICY teams_select_member_or_owner ON public.teams
  FOR SELECT TO authenticated
  USING (auth.uid() = owner_id OR public.is_team_member(id, auth.uid()));