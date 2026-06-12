
-- 1) team_invitations: restrict SELECT policy to authenticated role
ALTER POLICY inv_select_team_owner ON public.team_invitations TO authenticated;

-- 2) template_overrides: restrict ALL policy to authenticated role
ALTER POLICY "Users manage their own template overrides" ON public.template_overrides TO authenticated;

-- 3) profiles: add WITH CHECK to update policy so users can only update their own row
ALTER POLICY profiles_update_own ON public.profiles
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);
