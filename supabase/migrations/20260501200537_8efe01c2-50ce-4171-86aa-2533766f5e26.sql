-- Add missing DELETE policy on task_history
CREATE POLICY "task_history_delete_own"
ON public.task_history
FOR DELETE
USING (auth.uid() = user_id);