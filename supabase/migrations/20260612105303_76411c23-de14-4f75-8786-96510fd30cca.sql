
-- capture-images: owner can update own files (user-id prefixed path)
CREATE POLICY "Users can update their own capture images"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'capture-images' AND (auth.uid())::text = (storage.foldername(name))[1])
WITH CHECK (bucket_id = 'capture-images' AND (auth.uid())::text = (storage.foldername(name))[1]);

-- task-attachments: owner can update own files
CREATE POLICY "Users can update their own task attachments"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'task-attachments' AND (auth.uid())::text = (storage.foldername(name))[1])
WITH CHECK (bucket_id = 'task-attachments' AND (auth.uid())::text = (storage.foldername(name))[1]);

-- feedback-attachments: owner can update own files
CREATE POLICY "Users can update their own feedback attachments"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'feedback-attachments' AND (auth.uid())::text = (storage.foldername(name))[1])
WITH CHECK (bucket_id = 'feedback-attachments' AND (auth.uid())::text = (storage.foldername(name))[1]);

-- feedback-attachments: admins can update any file
CREATE POLICY "Admins can update any feedback attachment"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'feedback-attachments' AND (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'super_admin')))
WITH CHECK (bucket_id = 'feedback-attachments' AND (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'super_admin')));
