
-- 1. Dependencies
CREATE TABLE public.task_dependencies (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  task_id UUID NOT NULL,
  depends_on_task_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (task_id, depends_on_task_id),
  CHECK (task_id <> depends_on_task_id)
);
ALTER TABLE public.task_dependencies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "td_select_own" ON public.task_dependencies FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "td_insert_own" ON public.task_dependencies FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "td_delete_own" ON public.task_dependencies FOR DELETE TO authenticated USING (auth.uid() = user_id);
CREATE INDEX idx_td_task ON public.task_dependencies(task_id);
CREATE INDEX idx_td_depends ON public.task_dependencies(depends_on_task_id);

-- 2. Attachments
CREATE TABLE public.task_attachments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  task_id UUID NOT NULL,
  file_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT,
  file_size BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.task_attachments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ta_select_own" ON public.task_attachments FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "ta_insert_own" ON public.task_attachments FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "ta_delete_own" ON public.task_attachments FOR DELETE TO authenticated USING (auth.uid() = user_id);
CREATE INDEX idx_ta_task ON public.task_attachments(task_id);

-- 3. Storage bucket
INSERT INTO storage.buckets (id, name, public) VALUES ('task-attachments', 'task-attachments', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "ta_storage_select" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'task-attachments' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "ta_storage_insert" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'task-attachments' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "ta_storage_delete" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'task-attachments' AND auth.uid()::text = (storage.foldername(name))[1]);

-- 4. Linked note
ALTER TABLE public.tasks ADD COLUMN linked_note_id UUID;
