
CREATE TABLE public.feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  email text,
  category text NOT NULL DEFAULT 'general',
  message text NOT NULL,
  page_url text,
  user_agent text,
  status text NOT NULL DEFAULT 'new',
  admin_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX feedback_status_created_idx ON public.feedback (status, created_at DESC);
CREATE INDEX feedback_user_idx ON public.feedback (user_id);

ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY feedback_insert_own ON public.feedback
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE POLICY feedback_select_own ON public.feedback
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY feedback_select_admin ON public.feedback
  FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));

CREATE POLICY feedback_update_admin ON public.feedback
  FOR UPDATE TO authenticated USING (public.is_admin(auth.uid()));

CREATE POLICY feedback_delete_admin ON public.feedback
  FOR DELETE TO authenticated USING (public.is_admin(auth.uid()));

CREATE TRIGGER feedback_set_updated_at
  BEFORE UPDATE ON public.feedback
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
