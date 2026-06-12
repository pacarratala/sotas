
-- task_comments: align with team-task visibility
DROP POLICY IF EXISTS task_comments_select_own ON public.task_comments;
DROP POLICY IF EXISTS task_comments_insert_own ON public.task_comments;
DROP POLICY IF EXISTS task_comments_update_own ON public.task_comments;
DROP POLICY IF EXISTS task_comments_delete_own ON public.task_comments;

CREATE POLICY task_comments_select_own_or_team ON public.task_comments
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.tasks t
    WHERE t.id = task_comments.task_id
      AND (t.user_id = auth.uid() OR (t.team_id IS NOT NULL AND public.is_team_member(t.team_id, auth.uid())))
  )
);

CREATE POLICY task_comments_insert_own_or_team ON public.task_comments
FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (
    SELECT 1 FROM public.tasks t
    WHERE t.id = task_comments.task_id
      AND (t.user_id = auth.uid() OR (t.team_id IS NOT NULL AND public.is_team_member(t.team_id, auth.uid())))
  )
);

CREATE POLICY task_comments_update_own ON public.task_comments
FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY task_comments_delete_own ON public.task_comments
FOR DELETE TO authenticated
USING (auth.uid() = user_id);

-- task_dependencies: align with team-task visibility
DROP POLICY IF EXISTS td_select_own ON public.task_dependencies;
DROP POLICY IF EXISTS td_insert_own ON public.task_dependencies;
DROP POLICY IF EXISTS td_delete_own ON public.task_dependencies;

CREATE POLICY td_select_own_or_team ON public.task_dependencies
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.tasks t
    WHERE t.id = task_dependencies.task_id
      AND (t.user_id = auth.uid() OR (t.team_id IS NOT NULL AND public.is_team_member(t.team_id, auth.uid())))
  )
);

CREATE POLICY td_insert_own_or_team ON public.task_dependencies
FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (
    SELECT 1 FROM public.tasks t
    WHERE t.id = task_dependencies.task_id
      AND (t.user_id = auth.uid() OR (t.team_id IS NOT NULL AND public.is_team_member(t.team_id, auth.uid())))
  )
  AND EXISTS (
    SELECT 1 FROM public.tasks t2
    WHERE t2.id = task_dependencies.depends_on_task_id
      AND (t2.user_id = auth.uid() OR (t2.team_id IS NOT NULL AND public.is_team_member(t2.team_id, auth.uid())))
  )
);

CREATE POLICY td_delete_own_or_team ON public.task_dependencies
FOR DELETE TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.tasks t
    WHERE t.id = task_dependencies.task_id
      AND (t.user_id = auth.uid() OR (t.team_id IS NOT NULL AND public.is_team_member(t.team_id, auth.uid())))
  )
);

-- task_history: align with team-task visibility
DROP POLICY IF EXISTS task_history_select_own ON public.task_history;
DROP POLICY IF EXISTS task_history_insert_own ON public.task_history;

CREATE POLICY task_history_select_own_or_team ON public.task_history
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.tasks t
    WHERE t.id = task_history.task_id
      AND (t.user_id = auth.uid() OR (t.team_id IS NOT NULL AND public.is_team_member(t.team_id, auth.uid())))
  )
);

CREATE POLICY task_history_insert_own_or_team ON public.task_history
FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (
    SELECT 1 FROM public.tasks t
    WHERE t.id = task_history.task_id
      AND (t.user_id = auth.uid() OR (t.team_id IS NOT NULL AND public.is_team_member(t.team_id, auth.uid())))
  )
);
