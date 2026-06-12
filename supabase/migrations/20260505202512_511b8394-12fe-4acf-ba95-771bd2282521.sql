-- Add missing UPDATE policy on task_tags (deny all updates - junction table doesn't need updates)
CREATE POLICY "task_tags_update_own" ON public.task_tags
FOR UPDATE TO public
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Add missing UPDATE policy on voice-recordings storage bucket
CREATE POLICY "voice_recordings_update_own"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'voice-recordings' AND (storage.foldername(name))[1] = auth.uid()::text)
WITH CHECK (bucket_id = 'voice-recordings' AND (storage.foldername(name))[1] = auth.uid()::text);