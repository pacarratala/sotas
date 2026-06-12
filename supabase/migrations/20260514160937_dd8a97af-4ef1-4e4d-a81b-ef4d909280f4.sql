ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS time_spent integer NOT NULL DEFAULT 0;