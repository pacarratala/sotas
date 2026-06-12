ALTER FUNCTION public.allocate_project_prefix(uuid, text) SECURITY DEFINER;
ALTER FUNCTION public.derive_project_prefix(text) SECURITY DEFINER;
GRANT EXECUTE ON FUNCTION public.allocate_project_prefix(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.derive_project_prefix(text) TO authenticated, service_role;