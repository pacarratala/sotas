CREATE OR REPLACE FUNCTION public.enforce_free_project_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _count int;
BEGIN
  IF NEW.parent_id IS NULL AND NEW.user_id IS NOT NULL AND NEW.team_id IS NULL THEN
    IF NOT public.is_pro(NEW.user_id) THEN
      SELECT COUNT(*) INTO _count
      FROM public.projects
      WHERE user_id = NEW.user_id
        AND parent_id IS NULL
        AND team_id IS NULL
        AND archived = false;
      IF _count >= 3 THEN
        RAISE EXCEPTION 'free_plan_project_limit' USING ERRCODE = 'P0001',
          HINT = 'Free plan is limited to 3 projects. Upgrade to Pro for unlimited.';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;