-- 1. Add prefix column to projects (used on root projects only)
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS prefix text;

-- Unique per (user_id, prefix), only for root projects with a non-null prefix
CREATE UNIQUE INDEX IF NOT EXISTS projects_prefix_user_unique
  ON public.projects(user_id, prefix)
  WHERE prefix IS NOT NULL AND parent_id IS NULL;

-- 2. Add reference_id + sequence to tasks
ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS reference_id text,
  ADD COLUMN IF NOT EXISTS reference_seq integer;

CREATE UNIQUE INDEX IF NOT EXISTS tasks_reference_id_user_unique
  ON public.tasks(user_id, reference_id)
  WHERE reference_id IS NOT NULL;

-- 3. Counters table (per user, per prefix)
CREATE TABLE IF NOT EXISTS public.task_ref_counters (
  user_id uuid NOT NULL,
  prefix text NOT NULL,
  last_seq integer NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, prefix)
);

GRANT SELECT ON public.task_ref_counters TO authenticated;
GRANT ALL ON public.task_ref_counters TO service_role;

ALTER TABLE public.task_ref_counters ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS trc_select_own ON public.task_ref_counters;
CREATE POLICY trc_select_own ON public.task_ref_counters
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- 4. Derive a default prefix from a project name
CREATE OR REPLACE FUNCTION public.derive_project_prefix(_name text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  cleaned text;
  result text;
BEGIN
  cleaned := upper(regexp_replace(coalesce(_name, ''), '[^A-Za-z0-9 ]+', '', 'g'));
  cleaned := regexp_replace(cleaned, '\s+', ' ', 'g');
  cleaned := trim(cleaned);
  IF cleaned = '' THEN
    RETURN 'PROJ';
  END IF;
  IF position(' ' IN cleaned) > 0 THEN
    SELECT string_agg(left(w, 1), '') INTO result
    FROM (SELECT unnest(string_to_array(cleaned, ' ')) AS w) s
    WHERE w <> '';
    result := left(result, 5);
  ELSE
    result := left(cleaned, 4);
  END IF;
  IF length(result) < 2 THEN result := rpad(result, 2, 'X'); END IF;
  RETURN result;
END
$$;

-- 5. Find a free prefix for a user (base, base2, base3 ...)
CREATE OR REPLACE FUNCTION public.allocate_project_prefix(_user_id uuid, _base text)
RETURNS text
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  candidate text;
  n int := 1;
BEGIN
  candidate := _base;
  WHILE EXISTS (
    SELECT 1 FROM public.projects
    WHERE user_id = _user_id AND parent_id IS NULL AND prefix = candidate
  ) LOOP
    n := n + 1;
    candidate := _base || n::text;
  END LOOP;
  RETURN candidate;
END
$$;

-- 6. Trigger: ensure prefix on root projects, clear it on sub-projects
CREATE OR REPLACE FUNCTION public.set_project_prefix()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.parent_id IS NULL THEN
    IF NEW.prefix IS NULL OR btrim(NEW.prefix) = '' THEN
      NEW.prefix := public.allocate_project_prefix(NEW.user_id, public.derive_project_prefix(NEW.name));
    ELSE
      NEW.prefix := upper(regexp_replace(NEW.prefix, '[^A-Za-z0-9]+', '', 'g'));
      IF length(NEW.prefix) < 2 THEN
        NEW.prefix := public.allocate_project_prefix(NEW.user_id, public.derive_project_prefix(NEW.name));
      END IF;
    END IF;
  ELSE
    NEW.prefix := NULL;
  END IF;
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS trg_projects_set_prefix ON public.projects;
CREATE TRIGGER trg_projects_set_prefix
  BEFORE INSERT OR UPDATE OF prefix, name, parent_id ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.set_project_prefix();

-- 7. Trigger: assign reference_id at task creation if not set
CREATE OR REPLACE FUNCTION public.assign_task_reference()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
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
$$;

DROP TRIGGER IF EXISTS trg_tasks_assign_reference ON public.tasks;
CREATE TRIGGER trg_tasks_assign_reference
  BEFORE INSERT ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.assign_task_reference();

-- 8. Backfill: prefixes for existing root projects
DO $$
DECLARE r record; new_prefix text;
BEGIN
  FOR r IN
    SELECT id, user_id, name
      FROM public.projects
     WHERE parent_id IS NULL AND prefix IS NULL
     ORDER BY created_at
  LOOP
    new_prefix := public.allocate_project_prefix(r.user_id, public.derive_project_prefix(r.name));
    UPDATE public.projects SET prefix = new_prefix WHERE id = r.id;
  END LOOP;
END
$$;

-- 9. Backfill: reference_id for existing tasks (per user, per root prefix), ordered by created_at
DO $$
DECLARE
  r record;
  _prefix text;
  _root_id uuid;
  _parent_id uuid;
  _cur_prefix text;
  _seq int;
  _guard int;
BEGIN
  FOR r IN
    SELECT id, user_id, project_id
      FROM public.tasks
     WHERE reference_id IS NULL
     ORDER BY created_at
  LOOP
    _prefix := NULL;
    _guard := 0;
    IF r.project_id IS NOT NULL THEN
      _root_id := r.project_id;
      LOOP
        _guard := _guard + 1;
        EXIT WHEN _guard > 10;
        SELECT parent_id, prefix INTO _parent_id, _cur_prefix
          FROM public.projects WHERE id = _root_id;
        IF NOT FOUND THEN
          _prefix := NULL;
          EXIT;
        END IF;
        IF _parent_id IS NULL THEN
          _prefix := _cur_prefix;
          EXIT;
        END IF;
        _root_id := _parent_id;
      END LOOP;
    END IF;

    IF _prefix IS NULL OR _prefix = '' THEN
      _prefix := 'TASK';
    END IF;

    INSERT INTO public.task_ref_counters(user_id, prefix, last_seq)
    VALUES (r.user_id, _prefix, 1)
    ON CONFLICT (user_id, prefix)
    DO UPDATE SET last_seq = public.task_ref_counters.last_seq + 1
    RETURNING last_seq INTO _seq;

    UPDATE public.tasks
       SET reference_id = _prefix || '-' || _seq::text,
           reference_seq = _seq
     WHERE id = r.id;
  END LOOP;
END
$$;
