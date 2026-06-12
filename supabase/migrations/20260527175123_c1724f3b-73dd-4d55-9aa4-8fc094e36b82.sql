CREATE TABLE public.template_schedules (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  template_id uuid NOT NULL,
  target_client_id uuid NOT NULL,
  frequency text NOT NULL CHECK (frequency IN ('weekly','monthly','quarterly')),
  anchor_day integer NOT NULL,
  next_run_at date NOT NULL,
  last_run_at date,
  is_active boolean NOT NULL DEFAULT true,
  owner_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_template_schedules_owner_active ON public.template_schedules(owner_id, is_active, next_run_at);
CREATE INDEX idx_template_schedules_template ON public.template_schedules(template_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.template_schedules TO authenticated;
GRANT ALL ON public.template_schedules TO service_role;

ALTER TABLE public.template_schedules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "ts_select_own" ON public.template_schedules FOR SELECT TO authenticated USING (auth.uid() = owner_id);
CREATE POLICY "ts_insert_own" ON public.template_schedules FOR INSERT TO authenticated WITH CHECK (auth.uid() = owner_id);
CREATE POLICY "ts_update_own" ON public.template_schedules FOR UPDATE TO authenticated USING (auth.uid() = owner_id);
CREATE POLICY "ts_delete_own" ON public.template_schedules FOR DELETE TO authenticated USING (auth.uid() = owner_id);

CREATE TRIGGER trg_template_schedules_updated_at
BEFORE UPDATE ON public.template_schedules
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- When a template is deleted, mark all its schedules inactive
CREATE OR REPLACE FUNCTION public.deactivate_template_schedules_on_template_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.template_schedules SET is_active = false WHERE template_id = OLD.id AND is_active = true;
  RETURN OLD;
END;
$$;

CREATE TRIGGER trg_deactivate_schedules_on_template_delete
BEFORE DELETE ON public.templates
FOR EACH ROW EXECUTE FUNCTION public.deactivate_template_schedules_on_template_delete();