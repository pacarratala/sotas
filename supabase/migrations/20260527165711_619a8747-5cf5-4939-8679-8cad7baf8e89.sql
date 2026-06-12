
-- 1. Add new columns: client_id (denormalized), note (optional), ended_at (rename of stopped_at)
ALTER TABLE public.time_entries RENAME COLUMN stopped_at TO ended_at;
ALTER TABLE public.time_entries ADD COLUMN IF NOT EXISTS client_id uuid;
ALTER TABLE public.time_entries ADD COLUMN IF NOT EXISTS note text;
ALTER TABLE public.time_entries ADD CONSTRAINT time_entries_note_len CHECK (note IS NULL OR char_length(note) <= 200);

-- 2. Backfill project_id from task when missing
UPDATE public.time_entries te
SET project_id = t.project_id
FROM public.tasks t
WHERE te.task_id = t.id
  AND te.project_id IS NULL
  AND t.project_id IS NOT NULL;

-- 3. Backfill client_id from project (parent_id if sub-project, else self)
UPDATE public.time_entries te
SET client_id = COALESCE(p.parent_id, p.id)
FROM public.projects p
WHERE te.project_id = p.id
  AND te.client_id IS NULL;

-- 4. Partial unique index: at most one running entry per user
CREATE UNIQUE INDEX IF NOT EXISTS time_entries_one_running_per_user
  ON public.time_entries(user_id)
  WHERE ended_at IS NULL;

-- 5. Helpful index for cockpit queries
CREATE INDEX IF NOT EXISTS time_entries_client_user_idx
  ON public.time_entries(client_id, user_id, started_at DESC)
  WHERE client_id IS NOT NULL;
