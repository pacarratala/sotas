
CREATE TABLE public.feedback_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  feedback_id uuid NOT NULL REFERENCES public.feedback(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  path text NOT NULL,
  name text NOT NULL,
  size bigint,
  mime_type text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, DELETE ON public.feedback_attachments TO authenticated;
GRANT ALL ON public.feedback_attachments TO service_role;

ALTER TABLE public.feedback_attachments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "fa_insert_own" ON public.feedback_attachments
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "fa_select_own" ON public.feedback_attachments
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "fa_select_admin" ON public.feedback_attachments
  FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE POLICY "fa_delete_own" ON public.feedback_attachments
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "fa_delete_admin" ON public.feedback_attachments
  FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE INDEX feedback_attachments_feedback_idx ON public.feedback_attachments(feedback_id);

-- Storage policies for the feedback-attachments bucket
CREATE POLICY "feedback_att_user_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'feedback-attachments'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "feedback_att_user_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'feedback-attachments'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "feedback_att_user_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'feedback-attachments'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "feedback_att_admin_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'feedback-attachments'
    AND public.is_admin(auth.uid())
  );

CREATE POLICY "feedback_att_admin_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'feedback-attachments'
    AND public.is_admin(auth.uid())
  );
