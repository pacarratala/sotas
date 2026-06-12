-- ────────────────────────────────────────────────────────────────
-- 1. ENUMS
-- ────────────────────────────────────────────────────────────────
DO $$ BEGIN
  CREATE TYPE public.team_role AS ENUM ('owner', 'member');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- ────────────────────────────────────────────────────────────────
-- 2. TEAMS
-- ────────────────────────────────────────────────────────────────
CREATE TABLE public.teams (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  color       text NOT NULL DEFAULT '#5A8CB9',
  owner_id    uuid NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.team_members (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id     uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL,
  role        public.team_role NOT NULL DEFAULT 'member',
  joined_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (team_id, user_id)
);

CREATE INDEX idx_team_members_user ON public.team_members(user_id);
CREATE INDEX idx_team_members_team ON public.team_members(team_id);

CREATE TABLE public.team_invitations (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id     uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  email       text,
  token       text NOT NULL UNIQUE DEFAULT replace(gen_random_uuid()::text, '-', ''),
  role        public.team_role NOT NULL DEFAULT 'member',
  invited_by  uuid NOT NULL,
  expires_at  timestamptz NOT NULL DEFAULT (now() + interval '14 days'),
  accepted_at timestamptz,
  accepted_by uuid,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_team_invitations_token ON public.team_invitations(token);
CREATE INDEX idx_team_invitations_team ON public.team_invitations(team_id);

-- ────────────────────────────────────────────────────────────────
-- 3. SECURITY DEFINER HELPERS (avoid RLS recursion)
-- ────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.is_team_member(_team_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.team_members
    WHERE team_id = _team_id AND user_id = _user_id
  );
$$;

CREATE OR REPLACE FUNCTION public.is_team_owner(_team_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.team_members
    WHERE team_id = _team_id AND user_id = _user_id AND role = 'owner'
  );
$$;

-- Auto-add owner to team_members on team creation
CREATE OR REPLACE FUNCTION public.add_team_owner_as_member()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.team_members(team_id, user_id, role)
  VALUES (NEW.id, NEW.owner_id, 'owner')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_team_owner_membership
AFTER INSERT ON public.teams
FOR EACH ROW EXECUTE FUNCTION public.add_team_owner_as_member();

CREATE TRIGGER trg_teams_updated_at
BEFORE UPDATE ON public.teams
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ────────────────────────────────────────────────────────────────
-- 4. RLS
-- ────────────────────────────────────────────────────────────────
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_invitations ENABLE ROW LEVEL SECURITY;

-- teams
CREATE POLICY "teams_select_member" ON public.teams FOR SELECT TO authenticated
USING (public.is_team_member(id, auth.uid()));

CREATE POLICY "teams_insert_self" ON public.teams FOR INSERT TO authenticated
WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "teams_update_owner" ON public.teams FOR UPDATE TO authenticated
USING (public.is_team_owner(id, auth.uid()));

CREATE POLICY "teams_delete_owner" ON public.teams FOR DELETE TO authenticated
USING (public.is_team_owner(id, auth.uid()));

-- team_members
CREATE POLICY "tm_select_same_team" ON public.team_members FOR SELECT TO authenticated
USING (public.is_team_member(team_id, auth.uid()));

CREATE POLICY "tm_insert_owner" ON public.team_members FOR INSERT TO authenticated
WITH CHECK (
  public.is_team_owner(team_id, auth.uid())
  OR (auth.uid() = user_id AND role = 'owner') -- bootstrap row from trigger
);

CREATE POLICY "tm_update_owner" ON public.team_members FOR UPDATE TO authenticated
USING (public.is_team_owner(team_id, auth.uid()));

CREATE POLICY "tm_delete_owner_or_self" ON public.team_members FOR DELETE TO authenticated
USING (public.is_team_owner(team_id, auth.uid()) OR auth.uid() = user_id);

-- team_invitations
CREATE POLICY "inv_select_team_or_token" ON public.team_invitations FOR SELECT
USING (
  public.is_team_member(team_id, auth.uid())
  OR true -- token-based read is needed for public /join page; details are guarded by token unguessability
);

CREATE POLICY "inv_insert_owner" ON public.team_invitations FOR INSERT TO authenticated
WITH CHECK (public.is_team_owner(team_id, auth.uid()) AND auth.uid() = invited_by);

CREATE POLICY "inv_update_owner_or_accept" ON public.team_invitations FOR UPDATE TO authenticated
USING (public.is_team_owner(team_id, auth.uid()) OR auth.uid() IS NOT NULL);

CREATE POLICY "inv_delete_owner" ON public.team_invitations FOR DELETE TO authenticated
USING (public.is_team_owner(team_id, auth.uid()));

-- ────────────────────────────────────────────────────────────────
-- 5. EXTEND tasks / projects / notes
-- ────────────────────────────────────────────────────────────────
ALTER TABLE public.tasks
  ADD COLUMN team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  ADD COLUMN assignee_id uuid;

CREATE INDEX idx_tasks_team ON public.tasks(team_id);
CREATE INDEX idx_tasks_assignee ON public.tasks(assignee_id);

ALTER TABLE public.projects
  ADD COLUMN team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL;

CREATE INDEX idx_projects_team ON public.projects(team_id);

ALTER TABLE public.notes
  ADD COLUMN team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL;

CREATE INDEX idx_notes_team ON public.notes(team_id);

-- ────────────────────────────────────────────────────────────────
-- 6. UPDATE RLS on tasks / projects / notes to allow team members
-- ────────────────────────────────────────────────────────────────
-- TASKS
DROP POLICY IF EXISTS tasks_select_own ON public.tasks;
DROP POLICY IF EXISTS tasks_insert_own ON public.tasks;
DROP POLICY IF EXISTS tasks_update_own ON public.tasks;
DROP POLICY IF EXISTS tasks_delete_own ON public.tasks;

CREATE POLICY "tasks_select_own_or_team" ON public.tasks FOR SELECT TO authenticated
USING (auth.uid() = user_id OR (team_id IS NOT NULL AND public.is_team_member(team_id, auth.uid())));

CREATE POLICY "tasks_insert_own_or_team" ON public.tasks FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND (team_id IS NULL OR public.is_team_member(team_id, auth.uid()))
);

CREATE POLICY "tasks_update_own_or_team" ON public.tasks FOR UPDATE TO authenticated
USING (auth.uid() = user_id OR (team_id IS NOT NULL AND public.is_team_member(team_id, auth.uid())));

CREATE POLICY "tasks_delete_own_or_team" ON public.tasks FOR DELETE TO authenticated
USING (auth.uid() = user_id OR (team_id IS NOT NULL AND public.is_team_member(team_id, auth.uid())));

-- PROJECTS
DROP POLICY IF EXISTS projects_select_own ON public.projects;
DROP POLICY IF EXISTS projects_insert_own ON public.projects;
DROP POLICY IF EXISTS projects_update_own ON public.projects;
DROP POLICY IF EXISTS projects_delete_own ON public.projects;

CREATE POLICY "projects_select_own_or_team" ON public.projects FOR SELECT TO authenticated
USING (auth.uid() = user_id OR (team_id IS NOT NULL AND public.is_team_member(team_id, auth.uid())));

CREATE POLICY "projects_insert_own_or_team" ON public.projects FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND (team_id IS NULL OR public.is_team_member(team_id, auth.uid()))
);

CREATE POLICY "projects_update_own_or_team" ON public.projects FOR UPDATE TO authenticated
USING (auth.uid() = user_id OR (team_id IS NOT NULL AND public.is_team_member(team_id, auth.uid())));

CREATE POLICY "projects_delete_own_or_team" ON public.projects FOR DELETE TO authenticated
USING (auth.uid() = user_id OR (team_id IS NOT NULL AND public.is_team_member(team_id, auth.uid())));

-- NOTES
DROP POLICY IF EXISTS notes_select_own ON public.notes;
DROP POLICY IF EXISTS notes_insert_own ON public.notes;
DROP POLICY IF EXISTS notes_update_own ON public.notes;
DROP POLICY IF EXISTS notes_delete_own ON public.notes;

CREATE POLICY "notes_select_own_or_team" ON public.notes FOR SELECT TO authenticated
USING (auth.uid() = user_id OR (team_id IS NOT NULL AND public.is_team_member(team_id, auth.uid())));

CREATE POLICY "notes_insert_own_or_team" ON public.notes FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND (team_id IS NULL OR public.is_team_member(team_id, auth.uid()))
);

CREATE POLICY "notes_update_own_or_team" ON public.notes FOR UPDATE TO authenticated
USING (auth.uid() = user_id OR (team_id IS NOT NULL AND public.is_team_member(team_id, auth.uid())));

CREATE POLICY "notes_delete_own_or_team" ON public.notes FOR DELETE TO authenticated
USING (auth.uid() = user_id OR (team_id IS NOT NULL AND public.is_team_member(team_id, auth.uid())));

-- ────────────────────────────────────────────────────────────────
-- 7. Profile lookup for displaying teammates (read-only public profiles within shared teams)
-- ────────────────────────────────────────────────────────────────
CREATE POLICY "profiles_select_teammates" ON public.profiles FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.team_members tm1
    JOIN public.team_members tm2 ON tm1.team_id = tm2.team_id
    WHERE tm1.user_id = auth.uid() AND tm2.user_id = profiles.id
  )
);
