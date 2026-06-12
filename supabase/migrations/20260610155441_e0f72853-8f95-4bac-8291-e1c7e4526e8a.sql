
-- 1) Grandfather all existing users to Pro
UPDATE public.profiles
SET plan = 'pro'
WHERE plan IS DISTINCT FROM 'pro';

-- 2) Update default for handle_new_user trigger so new accounts start on Free
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.profiles (id, display_name, plan)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1)), 'free');
  RETURN NEW;
END;
$function$;

-- 3) Helper: is_pro(user_id)
CREATE OR REPLACE FUNCTION public.is_pro(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE(
    (SELECT plan = 'pro' FROM public.profiles WHERE id = _user_id LIMIT 1),
    false
  );
$$;

-- 4) Soft limits for Free users
CREATE OR REPLACE FUNCTION public.enforce_free_project_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _count int;
BEGIN
  IF NEW.kind = 'project' AND NEW.user_id IS NOT NULL AND NEW.team_id IS NULL THEN
    IF NOT public.is_pro(NEW.user_id) THEN
      SELECT COUNT(*) INTO _count
      FROM public.projects
      WHERE user_id = NEW.user_id
        AND kind = 'project'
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
$$;

DROP TRIGGER IF EXISTS trg_enforce_free_project_limit ON public.projects;
CREATE TRIGGER trg_enforce_free_project_limit
BEFORE INSERT ON public.projects
FOR EACH ROW EXECUTE FUNCTION public.enforce_free_project_limit();

CREATE OR REPLACE FUNCTION public.enforce_free_task_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _count int;
BEGIN
  IF NEW.user_id IS NOT NULL AND NEW.team_id IS NULL THEN
    IF NOT public.is_pro(NEW.user_id) THEN
      SELECT COUNT(*) INTO _count
      FROM public.tasks
      WHERE user_id = NEW.user_id
        AND team_id IS NULL
        AND archived = false
        AND completed = false;
      IF _count >= 100 THEN
        RAISE EXCEPTION 'free_plan_task_limit' USING ERRCODE = 'P0001',
          HINT = 'Free plan is limited to 100 active tasks. Complete or archive some, or upgrade to Pro.';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_free_task_limit ON public.tasks;
CREATE TRIGGER trg_enforce_free_task_limit
BEFORE INSERT ON public.tasks
FOR EACH ROW EXECUTE FUNCTION public.enforce_free_task_limit();
