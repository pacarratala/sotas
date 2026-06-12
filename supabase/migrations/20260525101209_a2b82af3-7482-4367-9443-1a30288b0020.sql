-- Captures table for Quick Capture inbox
CREATE TABLE public.captures (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('voice','text','link','image')),
  title TEXT,
  body TEXT,
  file_path TEXT,
  url TEXT,
  link_meta JSONB,
  transcript TEXT,
  duration_seconds INTEGER,
  workspace TEXT NOT NULL DEFAULT 'personal',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','triaged','discarded')),
  triaged_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_captures_user_status ON public.captures(user_id, status, created_at DESC);

ALTER TABLE public.captures ENABLE ROW LEVEL SECURITY;

CREATE POLICY captures_select_own ON public.captures FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY captures_insert_own ON public.captures FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY captures_update_own ON public.captures FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY captures_delete_own ON public.captures FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE TRIGGER captures_set_updated_at
BEFORE UPDATE ON public.captures
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Storage bucket for image captures
INSERT INTO storage.buckets (id, name, public) VALUES ('capture-images','capture-images', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "capture-images select own"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'capture-images' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "capture-images insert own"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'capture-images' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "capture-images delete own"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'capture-images' AND auth.uid()::text = (storage.foldername(name))[1]);

-- Also allow voice-recordings bucket to be used for standalone voice captures (no task)
CREATE POLICY "voice-recordings select own"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'voice-recordings' AND auth.uid()::text = (storage.foldername(name))[1]);