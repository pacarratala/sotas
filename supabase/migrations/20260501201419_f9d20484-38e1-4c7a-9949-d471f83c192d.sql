-- Create enum for task workflow status
CREATE TYPE public.task_status AS ENUM ('todo', 'on_hold', 'in_progress', 'review', 'done');

-- Add status column to tasks, default todo
ALTER TABLE public.tasks
ADD COLUMN status public.task_status NOT NULL DEFAULT 'todo';

-- Backfill: completed tasks → done
UPDATE public.tasks SET status = 'done' WHERE completed = true;