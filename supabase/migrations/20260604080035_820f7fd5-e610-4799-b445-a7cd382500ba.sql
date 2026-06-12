-- ============================================================
-- 1) Rate-limiting infrastructure (server-side only)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.rate_limits (
  id         BIGSERIAL PRIMARY KEY,
  user_id    UUID NOT NULL,
  scope      TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rate_limits_lookup_idx
  ON public.rate_limits (user_id, scope, created_at DESC);

-- service_role only — clients can never touch this table.
GRANT ALL ON public.rate_limits TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.rate_limits_id_seq TO service_role;

ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;
-- No policies → no access for anon/authenticated, even if grants were added.

-- Atomic "check and record" used by edge functions.
-- Returns TRUE when the call is allowed (and records it), FALSE when over the limit.
CREATE OR REPLACE FUNCTION public.check_and_record_rate_limit(
  _user_id          UUID,
  _scope            TEXT,
  _max              INT,
  _window_seconds   INT
) RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _count INT;
BEGIN
  IF _user_id IS NULL OR _scope IS NULL OR _max <= 0 OR _window_seconds <= 0 THEN
    RETURN FALSE;
  END IF;

  SELECT COUNT(*) INTO _count
  FROM public.rate_limits
  WHERE user_id = _user_id
    AND scope   = _scope
    AND created_at > (now() - make_interval(secs => _window_seconds));

  IF _count >= _max THEN
    RETURN FALSE;
  END IF;

  INSERT INTO public.rate_limits(user_id, scope) VALUES (_user_id, _scope);
  RETURN TRUE;
END;
$$;

-- Only service_role (edge functions) can call this.
REVOKE ALL ON FUNCTION public.check_and_record_rate_limit(UUID, TEXT, INT, INT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.check_and_record_rate_limit(UUID, TEXT, INT, INT) FROM anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.check_and_record_rate_limit(UUID, TEXT, INT, INT) TO service_role;

-- Periodically clean up old rows (kept lightweight; we just delete >30 days).
CREATE OR REPLACE FUNCTION public.cleanup_old_rate_limits() RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM public.rate_limits WHERE created_at < now() - interval '30 days';
$$;
REVOKE ALL ON FUNCTION public.cleanup_old_rate_limits() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.cleanup_old_rate_limits() FROM anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.cleanup_old_rate_limits() TO service_role;


-- ============================================================
-- 2) Lock down trigger-only / internal functions
--    These are invoked by triggers or edge functions (service_role)
--    and should NOT be exposed through the public Data API.
-- ============================================================
DO $$
DECLARE
  fn TEXT;
  trigger_funcs TEXT[] := ARRAY[
    'public.handle_new_user()',
    'public.set_updated_at()',
    'public.add_team_owner_as_member()',
    'public.validate_admin_session()',
    'public.log_task_change()',
    'public.deactivate_template_schedules_on_template_delete()',
    'public.tci_sync_completed_at()',
    'public.set_project_prefix()',
    'public.assign_task_reference()',
    'public.guard_profile_privileged_fields()',
    'public.derive_project_prefix(text)',
    'public.allocate_project_prefix(uuid, text)'
  ];
BEGIN
  FOREACH fn IN ARRAY trigger_funcs LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon, authenticated', fn);
  END LOOP;
END $$;

-- NOTE: The following SECURITY DEFINER functions intentionally remain
-- callable by `authenticated` (and used inside RLS policies):
--   has_role, is_admin, is_team_member, is_team_owner,
--   has_active_admin_session, get_teammate_profiles,
--   accept_team_invitation, get_invitation_by_token,
--   get_roadmap_vote_counts, increment_template_usage
-- Each is audited: they only return data the caller is already allowed to see.