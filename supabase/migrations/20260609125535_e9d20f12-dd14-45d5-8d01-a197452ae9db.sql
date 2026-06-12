
-- admin_logs: add INSERT policy so admin-authored writes through the API don't get silently blocked
CREATE POLICY "admin_logs_insert_admin" ON public.admin_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin(auth.uid()) AND actor_id = auth.uid());

-- rate_limits: allow users to read only their own rate-limit rows (writes still go via security-definer fn)
CREATE POLICY "rate_limits_select_own" ON public.rate_limits
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
