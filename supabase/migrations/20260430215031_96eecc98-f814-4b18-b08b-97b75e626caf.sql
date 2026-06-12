-- Add hierarchical parent reference
ALTER TABLE public.projects
ADD COLUMN parent_id UUID REFERENCES public.projects(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_projects_parent_id ON public.projects(parent_id);
CREATE INDEX IF NOT EXISTS idx_projects_user_parent ON public.projects(user_id, parent_id);