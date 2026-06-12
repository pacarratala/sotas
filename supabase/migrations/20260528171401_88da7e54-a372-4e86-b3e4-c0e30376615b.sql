-- 1. Usage metadata on templates
ALTER TABLE public.templates
  ADD COLUMN IF NOT EXISTS applied_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_applied_at timestamptz;

-- 2. Secure helper to bump usage stats from the client.
-- The base UPDATE policy on templates limits writes to custom templates owned
-- by the caller; this function lets ANY signed-in user increment the counters
-- on ANY visible template (built-in or custom) without widening that policy.
CREATE OR REPLACE FUNCTION public.increment_template_usage(p_template_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;
  UPDATE public.templates
     SET applied_count = COALESCE(applied_count, 0) + 1,
         last_applied_at = now()
   WHERE id = p_template_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.increment_template_usage(uuid) TO authenticated;

-- 3. Per-user favorites table
CREATE TABLE IF NOT EXISTS public.template_favorites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  template_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, template_id)
);

GRANT SELECT, INSERT, DELETE ON public.template_favorites TO authenticated;
GRANT ALL ON public.template_favorites TO service_role;

ALTER TABLE public.template_favorites ENABLE ROW LEVEL SECURITY;

CREATE POLICY "tfav_select_own"
  ON public.template_favorites FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "tfav_insert_own"
  ON public.template_favorites FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "tfav_delete_own"
  ON public.template_favorites FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_template_favorites_user ON public.template_favorites(user_id);
CREATE INDEX IF NOT EXISTS idx_template_favorites_template ON public.template_favorites(template_id);
