
-- 1. Drop unused role column from profiles
ALTER TABLE public.profiles DROP COLUMN IF EXISTS role;

-- 2. Trigger that prevents non-admin users from modifying privileged fields on their own profile
CREATE OR REPLACE FUNCTION public.guard_profile_privileged_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- service_role / edge functions have auth.uid() = NULL → allowed.
  -- admins are allowed.
  IF auth.uid() IS NOT NULL AND NOT public.is_admin(auth.uid()) THEN
    NEW.plan              := OLD.plan;
    NEW.plan_expires_at   := OLD.plan_expires_at;
    NEW.plan_source       := OLD.plan_source;
    NEW.suspended_at      := OLD.suspended_at;
    NEW.suspended_by      := OLD.suspended_by;
    NEW.suspended_reason  := OLD.suspended_reason;
    NEW.anonymized_at     := OLD.anonymized_at;
    NEW.deleted_at        := OLD.deleted_at;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_guard_privileged_fields ON public.profiles;
CREATE TRIGGER profiles_guard_privileged_fields
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profile_privileged_fields();

-- 3. Restrict roadmap_votes policies to authenticated role
DROP POLICY IF EXISTS "votes insert own" ON public.roadmap_votes;
DROP POLICY IF EXISTS "votes delete own" ON public.roadmap_votes;
DROP POLICY IF EXISTS "votes public read" ON public.roadmap_votes;

CREATE POLICY "votes_insert_own_auth" ON public.roadmap_votes
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE POLICY "votes_delete_own_auth" ON public.roadmap_votes
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "votes_select_all" ON public.roadmap_votes
  FOR SELECT TO authenticated, anon USING (true);

-- Likewise tighten roadmap_suggestions (was 'public' role)
DROP POLICY IF EXISTS "suggestions insert own" ON public.roadmap_suggestions;
DROP POLICY IF EXISTS "suggestions read own" ON public.roadmap_suggestions;

CREATE POLICY "suggestions_insert_own_auth" ON public.roadmap_suggestions
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE POLICY "suggestions_select_own_auth" ON public.roadmap_suggestions
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
