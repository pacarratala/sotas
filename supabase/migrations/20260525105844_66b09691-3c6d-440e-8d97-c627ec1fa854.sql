REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_admin(uuid) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.has_active_admin_session(uuid) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.validate_admin_session() FROM anon, authenticated;
