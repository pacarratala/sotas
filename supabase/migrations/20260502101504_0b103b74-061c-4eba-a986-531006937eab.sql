-- Normalize existing workspace values to lowercase
UPDATE public.projects SET workspace = lower(workspace) WHERE workspace <> lower(workspace);
UPDATE public.tasks SET workspace = lower(workspace) WHERE workspace <> lower(workspace);