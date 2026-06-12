
DROP POLICY IF EXISTS "ta_select_own" ON public.task_attachments;

CREATE POLICY "ta_select_own" ON public.task_attachments
FOR SELECT TO authenticated
USING (
  auth.uid() = user_id
  OR EXISTS (
    SELECT 1 FROM public.tasks t
    WHERE t.id = task_attachments.task_id
      AND (
        t.user_id = auth.uid()
        OR (t.team_id IS NOT NULL AND public.is_team_member(t.team_id, auth.uid()))
      )
  )
);
