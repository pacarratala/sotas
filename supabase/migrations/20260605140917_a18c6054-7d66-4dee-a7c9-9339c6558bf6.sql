-- Phase 2: notification triggers + delete policy + helper RPC

-- 1) Allow users to delete (dismiss) their own notifications
DROP POLICY IF EXISTS un_delete_own ON public.user_notifications;
CREATE POLICY un_delete_own ON public.user_notifications
FOR DELETE TO authenticated
USING (auth.uid() = user_id);

-- 2) Helper: actor display name (security definer to read profiles)
CREATE OR REPLACE FUNCTION public._actor_display_name(_user_id uuid)
RETURNS text
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(NULLIF(p.display_name, ''), 'Someone')
  FROM public.profiles p WHERE p.id = _user_id
  LIMIT 1;
$$;

-- 3) Notify on assignee change (INSERT or UPDATE)
CREATE OR REPLACE FUNCTION public.notify_task_assignment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _actor uuid := auth.uid();
  _actor_name text;
BEGIN
  -- only for team tasks where assignment actually changed and target is not the actor
  IF NEW.assignee_id IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND NEW.assignee_id IS NOT DISTINCT FROM OLD.assignee_id THEN
    RETURN NEW;
  END IF;
  IF _actor IS NULL OR NEW.assignee_id = _actor THEN RETURN NEW; END IF;

  _actor_name := public._actor_display_name(_actor);

  INSERT INTO public.user_notifications(user_id, kind, title, body, metadata)
  VALUES (
    NEW.assignee_id,
    'task_assigned',
    _actor_name || ' assigned a task to you',
    NEW.title,
    jsonb_build_object('task_id', NEW.id, 'team_id', NEW.team_id, 'actor_id', _actor)
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_task_assignment ON public.tasks;
CREATE TRIGGER trg_notify_task_assignment
AFTER INSERT OR UPDATE OF assignee_id ON public.tasks
FOR EACH ROW EXECUTE FUNCTION public.notify_task_assignment();

-- 4) Notify task creator when assignee completes their task
CREATE OR REPLACE FUNCTION public.notify_task_completion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _actor uuid := auth.uid();
  _actor_name text;
BEGIN
  IF NEW.completed IS NOT DISTINCT FROM OLD.completed THEN RETURN NEW; END IF;
  IF NOT NEW.completed THEN RETURN NEW; END IF;
  IF _actor IS NULL OR _actor = NEW.user_id THEN RETURN NEW; END IF;
  -- only notify creator if creator is different from the actor (i.e. assignee completed it)

  _actor_name := public._actor_display_name(_actor);

  INSERT INTO public.user_notifications(user_id, kind, title, body, metadata)
  VALUES (
    NEW.user_id,
    'task_completed',
    _actor_name || ' completed a task',
    NEW.title,
    jsonb_build_object('task_id', NEW.id, 'team_id', NEW.team_id, 'actor_id', _actor)
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_task_completion ON public.tasks;
CREATE TRIGGER trg_notify_task_completion
AFTER UPDATE OF completed ON public.tasks
FOR EACH ROW EXECUTE FUNCTION public.notify_task_completion();

-- 5) Notify creator + assignee on new task comment (excluding the author)
CREATE OR REPLACE FUNCTION public.notify_task_comment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _actor uuid := NEW.user_id;
  _actor_name text;
  _task RECORD;
  _recipients uuid[];
  _recipient uuid;
BEGIN
  SELECT id, title, user_id, assignee_id, team_id INTO _task
  FROM public.tasks WHERE id = NEW.task_id;
  IF NOT FOUND THEN RETURN NEW; END IF;

  _actor_name := public._actor_display_name(_actor);
  _recipients := ARRAY[]::uuid[];
  IF _task.user_id     IS NOT NULL AND _task.user_id     <> _actor THEN _recipients := _recipients || _task.user_id; END IF;
  IF _task.assignee_id IS NOT NULL AND _task.assignee_id <> _actor AND _task.assignee_id <> _task.user_id THEN
    _recipients := _recipients || _task.assignee_id;
  END IF;

  FOREACH _recipient IN ARRAY _recipients LOOP
    INSERT INTO public.user_notifications(user_id, kind, title, body, metadata)
    VALUES (
      _recipient,
      'task_comment',
      _actor_name || ' commented on a task',
      _task.title || ' — ' || left(NEW.body, 140),
      jsonb_build_object('task_id', _task.id, 'team_id', _task.team_id, 'actor_id', _actor, 'comment_id', NEW.id)
    );
  END LOOP;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_task_comment ON public.task_comments;
CREATE TRIGGER trg_notify_task_comment
AFTER INSERT ON public.task_comments
FOR EACH ROW EXECUTE FUNCTION public.notify_task_comment();

-- 6) Add user_notifications to the realtime publication so the bell updates live
ALTER PUBLICATION supabase_realtime ADD TABLE public.user_notifications;
