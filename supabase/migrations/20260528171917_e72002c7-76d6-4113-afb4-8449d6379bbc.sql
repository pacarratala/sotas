
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS onboarding_tour_completed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS onboarding_tour_current_step smallint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS default_workspace text NOT NULL DEFAULT 'all';

ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false;
