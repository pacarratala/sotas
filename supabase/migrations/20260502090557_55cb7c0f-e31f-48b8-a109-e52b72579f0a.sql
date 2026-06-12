ALTER TABLE public.projects ADD COLUMN workspace text NOT NULL DEFAULT 'personal';
CREATE INDEX idx_projects_workspace ON public.projects (workspace);
