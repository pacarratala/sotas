
CREATE OR REPLACE FUNCTION public.get_my_ai_usage()
RETURNS TABLE(scope text, used integer, max_allowed integer, window_seconds integer)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  WITH limits(scope, max_allowed, window_seconds) AS (
    VALUES
      ('task-ai',          60, 3600),
      ('transcribe-voice', 30, 3600)
  )
  SELECT
    l.scope,
    COALESCE((
      SELECT COUNT(*)::int
      FROM public.rate_limits r
      WHERE r.user_id = _uid
        AND r.scope = l.scope
        AND r.created_at > (now() - make_interval(secs => l.window_seconds))
    ), 0) AS used,
    l.max_allowed,
    l.window_seconds
  FROM limits l;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_my_ai_usage() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_ai_usage() TO authenticated;
