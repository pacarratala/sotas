ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS source_note_id uuid NULL
  REFERENCES public.notes(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS tasks_source_note_id_idx
  ON public.tasks(source_note_id)
  WHERE source_note_id IS NOT NULL;