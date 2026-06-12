
-- Storage bucket for voice recordings
INSERT INTO storage.buckets (id, name, public)
VALUES ('voice-recordings', 'voice-recordings', true);

-- Storage policies
CREATE POLICY "Anyone can read voice recordings"
ON storage.objects FOR SELECT
USING (bucket_id = 'voice-recordings');

CREATE POLICY "Authenticated users can upload voice recordings"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'voice-recordings' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can delete own voice recordings"
ON storage.objects FOR DELETE
USING (bucket_id = 'voice-recordings' AND auth.uid()::text = (storage.foldername(name))[1]);

-- Voice notes table
CREATE TABLE public.voice_notes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  task_id UUID NOT NULL,
  user_id UUID NOT NULL,
  file_path TEXT NOT NULL,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.voice_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "voice_notes_select_own"
ON public.voice_notes FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "voice_notes_insert_own"
ON public.voice_notes FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "voice_notes_delete_own"
ON public.voice_notes FOR DELETE
USING (auth.uid() = user_id);
