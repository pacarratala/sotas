ALTER TABLE public.planner_preferences
  ADD COLUMN IF NOT EXISTS daily_task_goal int NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS weekly_task_goal int NOT NULL DEFAULT 25;