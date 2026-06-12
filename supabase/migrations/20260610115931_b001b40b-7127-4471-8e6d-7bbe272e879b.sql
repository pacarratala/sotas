
CREATE TABLE public.task_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body text NOT NULL,
  progress smallint,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT task_updates_body_length CHECK (char_length(body) BETWEEN 1 AND 280),
  CONSTRAINT task_updates_progress_range CHECK (progress IS NULL OR (progress >= 0 AND progress <= 100))
);

CREATE INDEX task_updates_task_id_idx ON public.task_updates(task_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.task_updates TO authenticated;
GRANT ALL ON public.task_updates TO service_role;

ALTER TABLE public.task_updates ENABLE ROW LEVEL SECURITY;

CREATE POLICY task_updates_select_own_or_team ON public.task_updates
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.tasks t
    WHERE t.id = task_updates.task_id
      AND (t.user_id = auth.uid() OR (t.team_id IS NOT NULL AND public.is_team_member(t.team_id, auth.uid())))
  )
);

CREATE POLICY task_updates_insert_own_or_team ON public.task_updates
FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (
    SELECT 1 FROM public.tasks t
    WHERE t.id = task_updates.task_id
      AND (t.user_id = auth.uid() OR (t.team_id IS NOT NULL AND public.is_team_member(t.team_id, auth.uid())))
  )
);

CREATE POLICY task_updates_update_own ON public.task_updates
FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY task_updates_delete_own ON public.task_updates
FOR DELETE TO authenticated
USING (auth.uid() = user_id);

CREATE TRIGGER task_updates_set_updated_at
  BEFORE UPDATE ON public.task_updates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER PUBLICATION supabase_realtime ADD TABLE public.task_updates;
