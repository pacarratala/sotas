
CREATE TABLE public.templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) <= 80),
  description text CHECK (description IS NULL OR char_length(description) <= 300),
  category text NOT NULL DEFAULT 'other' CHECK (category IN ('seo','content','marketing','onboarding','audit','reporting','other')),
  icon text NOT NULL DEFAULT 'template',
  color text NOT NULL DEFAULT 'indigo',
  origin text NOT NULL DEFAULT 'custom' CHECK (origin IN ('builtin','custom')),
  owner_id uuid,
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.template_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL REFERENCES public.templates(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) <= 120),
  description text,
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high')),
  default_status text NOT NULL DEFAULT 'todo' CHECK (default_status IN ('todo','on_hold','in_progress')),
  due_offset_days integer NOT NULL DEFAULT 0,
  sub_project_label text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_template_tasks_template_id ON public.template_tasks(template_id);
CREATE INDEX idx_templates_owner ON public.templates(owner_id);
CREATE INDEX idx_templates_origin ON public.templates(origin);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.templates TO authenticated;
GRANT ALL ON public.templates TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.template_tasks TO authenticated;
GRANT ALL ON public.template_tasks TO service_role;

ALTER TABLE public.templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.template_tasks ENABLE ROW LEVEL SECURITY;

-- templates policies
CREATE POLICY templates_select_visible ON public.templates
  FOR SELECT TO authenticated
  USING (origin = 'builtin' OR owner_id = auth.uid());

CREATE POLICY templates_insert_own ON public.templates
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid() AND origin = 'custom');

CREATE POLICY templates_update_own ON public.templates
  FOR UPDATE TO authenticated
  USING (owner_id = auth.uid() AND origin = 'custom')
  WITH CHECK (owner_id = auth.uid() AND origin = 'custom');

CREATE POLICY templates_delete_own ON public.templates
  FOR DELETE TO authenticated
  USING (owner_id = auth.uid() AND origin = 'custom');

-- template_tasks policies (inherit from parent template)
CREATE POLICY template_tasks_select_visible ON public.template_tasks
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.templates t
    WHERE t.id = template_tasks.template_id
      AND (t.origin = 'builtin' OR t.owner_id = auth.uid())
  ));

CREATE POLICY template_tasks_insert_own ON public.template_tasks
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.templates t
    WHERE t.id = template_tasks.template_id
      AND t.owner_id = auth.uid()
      AND t.origin = 'custom'
  ));

CREATE POLICY template_tasks_update_own ON public.template_tasks
  FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.templates t
    WHERE t.id = template_tasks.template_id
      AND t.owner_id = auth.uid()
      AND t.origin = 'custom'
  ));

CREATE POLICY template_tasks_delete_own ON public.template_tasks
  FOR DELETE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.templates t
    WHERE t.id = template_tasks.template_id
      AND t.owner_id = auth.uid()
      AND t.origin = 'custom'
  ));

CREATE TRIGGER templates_set_updated_at
  BEFORE UPDATE ON public.templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
