
-- ============================================
-- Restrict all RLS policies to authenticated role
-- ============================================

-- categories
DROP POLICY IF EXISTS "categories_delete_own" ON public.categories;
DROP POLICY IF EXISTS "categories_insert_own" ON public.categories;
DROP POLICY IF EXISTS "categories_select_own" ON public.categories;
DROP POLICY IF EXISTS "categories_update_own" ON public.categories;

CREATE POLICY "categories_select_own" ON public.categories FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "categories_insert_own" ON public.categories FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "categories_update_own" ON public.categories FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "categories_delete_own" ON public.categories FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- profiles
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;

CREATE POLICY "profiles_select_own" ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = id);
CREATE POLICY "profiles_insert_own" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);

-- projects
DROP POLICY IF EXISTS "projects_delete_own" ON public.projects;
DROP POLICY IF EXISTS "projects_insert_own" ON public.projects;
DROP POLICY IF EXISTS "projects_select_own" ON public.projects;
DROP POLICY IF EXISTS "projects_update_own" ON public.projects;

CREATE POLICY "projects_select_own" ON public.projects FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "projects_insert_own" ON public.projects FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "projects_update_own" ON public.projects FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "projects_delete_own" ON public.projects FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- tags
DROP POLICY IF EXISTS "tags_delete_own" ON public.tags;
DROP POLICY IF EXISTS "tags_insert_own" ON public.tags;
DROP POLICY IF EXISTS "tags_select_own" ON public.tags;
DROP POLICY IF EXISTS "tags_update_own" ON public.tags;

CREATE POLICY "tags_select_own" ON public.tags FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "tags_insert_own" ON public.tags FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "tags_update_own" ON public.tags FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "tags_delete_own" ON public.tags FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- task_comments
DROP POLICY IF EXISTS "task_comments_delete_own" ON public.task_comments;
DROP POLICY IF EXISTS "task_comments_insert_own" ON public.task_comments;
DROP POLICY IF EXISTS "task_comments_select_own" ON public.task_comments;
DROP POLICY IF EXISTS "task_comments_update_own" ON public.task_comments;

CREATE POLICY "task_comments_select_own" ON public.task_comments FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "task_comments_insert_own" ON public.task_comments FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "task_comments_update_own" ON public.task_comments FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "task_comments_delete_own" ON public.task_comments FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- task_history (immutable audit log — no DELETE, no UPDATE)
DROP POLICY IF EXISTS "task_history_delete_own" ON public.task_history;
DROP POLICY IF EXISTS "task_history_insert_own" ON public.task_history;
DROP POLICY IF EXISTS "task_history_select_own" ON public.task_history;

CREATE POLICY "task_history_select_own" ON public.task_history FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "task_history_insert_own" ON public.task_history FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

-- task_tags
DROP POLICY IF EXISTS "task_tags_delete_own" ON public.task_tags;
DROP POLICY IF EXISTS "task_tags_insert_own" ON public.task_tags;
DROP POLICY IF EXISTS "task_tags_select_own" ON public.task_tags;
DROP POLICY IF EXISTS "task_tags_update_own" ON public.task_tags;

CREATE POLICY "task_tags_select_own" ON public.task_tags FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "task_tags_insert_own" ON public.task_tags FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "task_tags_update_own" ON public.task_tags FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "task_tags_delete_own" ON public.task_tags FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- tasks
DROP POLICY IF EXISTS "tasks_delete_own" ON public.tasks;
DROP POLICY IF EXISTS "tasks_insert_own" ON public.tasks;
DROP POLICY IF EXISTS "tasks_select_own" ON public.tasks;
DROP POLICY IF EXISTS "tasks_update_own" ON public.tasks;

CREATE POLICY "tasks_select_own" ON public.tasks FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "tasks_insert_own" ON public.tasks FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "tasks_update_own" ON public.tasks FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "tasks_delete_own" ON public.tasks FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- time_entries
DROP POLICY IF EXISTS "time_entries_delete_own" ON public.time_entries;
DROP POLICY IF EXISTS "time_entries_insert_own" ON public.time_entries;
DROP POLICY IF EXISTS "time_entries_select_own" ON public.time_entries;
DROP POLICY IF EXISTS "time_entries_update_own" ON public.time_entries;

CREATE POLICY "time_entries_select_own" ON public.time_entries FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "time_entries_insert_own" ON public.time_entries FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "time_entries_update_own" ON public.time_entries FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "time_entries_delete_own" ON public.time_entries FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- voice_notes
DROP POLICY IF EXISTS "voice_notes_delete_own" ON public.voice_notes;
DROP POLICY IF EXISTS "voice_notes_insert_own" ON public.voice_notes;
DROP POLICY IF EXISTS "voice_notes_select_own" ON public.voice_notes;

CREATE POLICY "voice_notes_select_own" ON public.voice_notes FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "voice_notes_insert_own" ON public.voice_notes FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "voice_notes_delete_own" ON public.voice_notes FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- storage: voice-recordings
DROP POLICY IF EXISTS "Users can delete own voice recordings" ON storage.objects;
DROP POLICY IF EXISTS "Users can read own voice recordings" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload voice recordings" ON storage.objects;
DROP POLICY IF EXISTS "voice_recordings_update_own" ON storage.objects;

CREATE POLICY "Users can read own voice recordings" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'voice-recordings' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "Users can upload voice recordings" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'voice-recordings' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "voice_recordings_update_own" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'voice-recordings' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "Users can delete own voice recordings" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'voice-recordings' AND auth.uid()::text = (storage.foldername(name))[1]);
