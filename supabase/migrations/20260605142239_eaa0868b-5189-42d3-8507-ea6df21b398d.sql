
REVOKE EXECUTE ON FUNCTION public.get_team_stats(uuid, timestamptz, timestamptz) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_team_activity(uuid, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_team_stats(uuid, timestamptz, timestamptz) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_team_activity(uuid, int) TO authenticated, service_role;
