ALTER TABLE public.tasks
  ADD COLUMN archived boolean NOT NULL DEFAULT false,
  ADD COLUMN archived_at timestamptz NULL;

CREATE INDEX IF NOT EXISTS idx_tasks_user_archived ON public.tasks (user_id, archived);