
-- 1) Remove profiles from the realtime publication to prevent CDC leakage
--    of plan/suspension/onboarding fields to other authenticated subscribers.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'profiles'
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime DROP TABLE public.profiles';
  END IF;
END $$;

-- 2) task_ref_counters: add explicit write policies scoped to auth.uid().
--    Writes normally happen through the SECURITY DEFINER trigger
--    assign_task_reference, which bypasses RLS — these policies just make the
--    intent unambiguous for any direct client access.
DROP POLICY IF EXISTS trc_insert_own ON public.task_ref_counters;
DROP POLICY IF EXISTS trc_update_own ON public.task_ref_counters;
DROP POLICY IF EXISTS trc_delete_own ON public.task_ref_counters;

CREATE POLICY trc_insert_own
  ON public.task_ref_counters
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY trc_update_own
  ON public.task_ref_counters
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY trc_delete_own
  ON public.task_ref_counters
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);
