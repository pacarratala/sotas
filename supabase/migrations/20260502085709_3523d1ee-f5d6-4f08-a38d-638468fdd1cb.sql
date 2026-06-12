-- Add workspace column to tasks
ALTER TABLE public.tasks ADD COLUMN workspace text NOT NULL DEFAULT 'personal';

-- Add index for filtering
CREATE INDEX idx_tasks_workspace ON public.tasks (workspace);
