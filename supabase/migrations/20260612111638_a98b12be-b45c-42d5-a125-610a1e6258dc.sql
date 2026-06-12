ALTER TABLE public.voice_notes ADD COLUMN IF NOT EXISTS read_at timestamptz NULL;

CREATE POLICY "voice_notes_update_own" ON public.voice_notes
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);