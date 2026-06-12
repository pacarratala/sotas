CREATE OR REPLACE FUNCTION public.assign_task_reference()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _prefix text;
  _root_id uuid;
  _parent_id uuid;
  _seq int;
  _guard int := 0;
BEGIN
  IF NEW.reference_id IS NOT NULL AND NEW.reference_id <> '' THEN
    RETURN NEW;
  END IF;

  IF NEW.project_id IS NOT NULL THEN
    _root_id := NEW.project_id;
    LOOP
      _guard := _guard + 1;
      EXIT WHEN _guard > 10;
      SELECT parent_id, prefix INTO _parent_id, _prefix
        FROM public.projects WHERE id = _root_id;
      IF NOT FOUND THEN
        _prefix := NULL;
        EXIT;
      END IF;
      IF _parent_id IS NULL THEN EXIT; END IF;
      _root_id := _parent_id;
    END LOOP;
  END IF;

  IF _prefix IS NULL OR _prefix = '' THEN
    _prefix := 'TASK';
  END IF;

  INSERT INTO public.task_ref_counters(user_id, prefix, last_seq)
  VALUES (NEW.user_id, _prefix, 1)
  ON CONFLICT (user_id, prefix)
  DO UPDATE SET last_seq = public.task_ref_counters.last_seq + 1
  RETURNING last_seq INTO _seq;

  NEW.reference_seq := _seq;
  NEW.reference_id := _prefix || '-' || _seq::text;
  RETURN NEW;
END
$function$;