-- Phase 1: enrich team_role with admin + viewer, add permission helpers, tighten RLS

-- 1) Extend the enum (use IF NOT EXISTS for idempotency)
ALTER TYPE public.team_role ADD VALUE IF NOT EXISTS 'admin' BEFORE 'member';
ALTER TYPE public.team_role ADD VALUE IF NOT EXISTS 'viewer';

-- 2) Helper functions (use ::text to avoid same-tx enum-literal issue)
CREATE OR REPLACE FUNCTION public.team_role_of(_team_id uuid, _user_id uuid)
RETURNS text
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role::text FROM public.team_members
  WHERE team_id = _team_id AND user_id = _user_id
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_team_admin(_team_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.team_members
    WHERE team_id = _team_id AND user_id = _user_id
      AND role::text IN ('owner', 'admin')
  );
$$;

-- can write team rows = any member except viewer
CREATE OR REPLACE FUNCTION public.can_write_team(_team_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.team_members
    WHERE team_id = _team_id AND user_id = _user_id
      AND role::text <> 'viewer'
  );
$$;

-- 3) Tighten write RLS so viewers are read-only on team-scoped tasks/projects/notes
-- TASKS
DROP POLICY IF EXISTS tasks_insert_own_or_team ON public.tasks;
DROP POLICY IF EXISTS tasks_update_own_or_team ON public.tasks;
DROP POLICY IF EXISTS tasks_delete_own_or_team ON public.tasks;

CREATE POLICY tasks_insert_own_or_team ON public.tasks
FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND (team_id IS NULL OR public.can_write_team(team_id, auth.uid()))
);

CREATE POLICY tasks_update_own_or_team ON public.tasks
FOR UPDATE TO authenticated
USING (
  auth.uid() = user_id
  OR (team_id IS NOT NULL AND public.can_write_team(team_id, auth.uid()))
);

CREATE POLICY tasks_delete_own_or_team ON public.tasks
FOR DELETE TO authenticated
USING (
  auth.uid() = user_id
  OR (team_id IS NOT NULL AND public.can_write_team(team_id, auth.uid()))
);

-- PROJECTS
DROP POLICY IF EXISTS projects_insert_own_or_team ON public.projects;
DROP POLICY IF EXISTS projects_update_own_or_team ON public.projects;
DROP POLICY IF EXISTS projects_delete_own_or_team ON public.projects;

CREATE POLICY projects_insert_own_or_team ON public.projects
FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND (team_id IS NULL OR public.can_write_team(team_id, auth.uid()))
);

CREATE POLICY projects_update_own_or_team ON public.projects
FOR UPDATE TO authenticated
USING (
  auth.uid() = user_id
  OR (team_id IS NOT NULL AND public.can_write_team(team_id, auth.uid()))
);

CREATE POLICY projects_delete_own_or_team ON public.projects
FOR DELETE TO authenticated
USING (
  auth.uid() = user_id
  OR (team_id IS NOT NULL AND public.can_write_team(team_id, auth.uid()))
);

-- NOTES
DROP POLICY IF EXISTS notes_insert_own_or_team ON public.notes;
DROP POLICY IF EXISTS notes_update_own_or_team ON public.notes;
DROP POLICY IF EXISTS notes_delete_own_or_team ON public.notes;

CREATE POLICY notes_insert_own_or_team ON public.notes
FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND (team_id IS NULL OR public.can_write_team(team_id, auth.uid()))
);

CREATE POLICY notes_update_own_or_team ON public.notes
FOR UPDATE TO authenticated
USING (
  auth.uid() = user_id
  OR (team_id IS NOT NULL AND public.can_write_team(team_id, auth.uid()))
);

CREATE POLICY notes_delete_own_or_team ON public.notes
FOR DELETE TO authenticated
USING (
  auth.uid() = user_id
  OR (team_id IS NOT NULL AND public.can_write_team(team_id, auth.uid()))
);

-- 4) Let admins (not only owners) manage team members & invitations
DROP POLICY IF EXISTS tm_insert_owner ON public.team_members;
DROP POLICY IF EXISTS tm_update_owner ON public.team_members;
DROP POLICY IF EXISTS tm_delete_owner_or_self ON public.team_members;

CREATE POLICY tm_insert_owner_or_admin ON public.team_members
FOR INSERT TO authenticated
WITH CHECK (public.is_team_admin(team_id, auth.uid()));

CREATE POLICY tm_update_owner_or_admin ON public.team_members
FOR UPDATE TO authenticated
USING (public.is_team_admin(team_id, auth.uid()));

CREATE POLICY tm_delete_owner_admin_or_self ON public.team_members
FOR DELETE TO authenticated
USING (public.is_team_admin(team_id, auth.uid()) OR auth.uid() = user_id);
