
DROP POLICY "Anyone can read voice recordings" ON storage.objects;

CREATE POLICY "Users can read own voice recordings"
ON storage.objects FOR SELECT
USING (bucket_id = 'voice-recordings' AND auth.uid()::text = (storage.foldername(name))[1]);
