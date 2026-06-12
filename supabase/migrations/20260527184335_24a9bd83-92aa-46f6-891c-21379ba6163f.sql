CREATE TABLE public.task_checklist_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) <= 200),
  is_done boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.task_checklist_items TO authenticated;
GRANT ALL ON public.task_checklist_items TO service_role;

ALTER TABLE public.task_checklist_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY tci_select_via_task ON public.task_checklist_items FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.tasks t
  WHERE t.id = task_checklist_items.task_id
    AND (t.user_id = auth.uid() OR (t.team_id IS NOT NULL AND public.is_team_member(t.team_id, auth.uid())))
));

CREATE POLICY tci_insert_via_task ON public.task_checklist_items FOR INSERT TO authenticated
WITH CHECK (EXISTS (
  SELECT 1 FROM public.tasks t
  WHERE t.id = task_checklist_items.task_id
    AND (t.user_id = auth.uid() OR (t.team_id IS NOT NULL AND public.is_team_member(t.team_id, auth.uid())))
));

CREATE POLICY tci_update_via_task ON public.task_checklist_items FOR UPDATE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.tasks t
  WHERE t.id = task_checklist_items.task_id
    AND (t.user_id = auth.uid() OR (t.team_id IS NOT NULL AND public.is_team_member(t.team_id, auth.uid())))
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.tasks t
  WHERE t.id = task_checklist_items.task_id
    AND (t.user_id = auth.uid() OR (t.team_id IS NOT NULL AND public.is_team_member(t.team_id, auth.uid())))
));

CREATE POLICY tci_delete_via_task ON public.task_checklist_items FOR DELETE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.tasks t
  WHERE t.id = task_checklist_items.task_id
    AND (t.user_id = auth.uid() OR (t.team_id IS NOT NULL AND public.is_team_member(t.team_id, auth.uid())))
));

CREATE INDEX idx_tci_task_sort ON public.task_checklist_items(task_id, sort_order);

CREATE TRIGGER set_tci_updated_at
BEFORE UPDATE ON public.task_checklist_items
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.tci_sync_completed_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.is_done AND NEW.completed_at IS NULL THEN
      NEW.completed_at := now();
    ELSIF NOT NEW.is_done THEN
      NEW.completed_at := NULL;
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.is_done IS DISTINCT FROM OLD.is_done THEN
    IF NEW.is_done THEN NEW.completed_at := now();
    ELSE NEW.completed_at := NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER tci_sync_completed_at_trg
BEFORE INSERT OR UPDATE ON public.task_checklist_items
FOR EACH ROW EXECUTE FUNCTION public.tci_sync_completed_at();