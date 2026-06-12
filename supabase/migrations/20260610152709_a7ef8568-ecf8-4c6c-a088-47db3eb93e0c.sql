CREATE TABLE public.template_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  template_id uuid NOT NULL REFERENCES public.templates(id) ON DELETE CASCADE,
  name text,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, template_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.template_overrides TO authenticated;
GRANT ALL ON public.template_overrides TO service_role;

ALTER TABLE public.template_overrides ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their own template overrides"
  ON public.template_overrides FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER template_overrides_set_updated_at
  BEFORE UPDATE ON public.template_overrides
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX template_overrides_user_id_idx ON public.template_overrides(user_id);
CREATE INDEX template_overrides_template_id_idx ON public.template_overrides(template_id);