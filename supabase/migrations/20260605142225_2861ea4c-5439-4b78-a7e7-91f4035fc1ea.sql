
CREATE OR REPLACE FUNCTION public.get_team_stats(_team_id uuid, _from timestamptz, _to timestamptz)
RETURNS TABLE(
  user_id uuid,
  display_name text,
  avatar_url text,
  role text,
  done_count bigint,
  in_progress_count bigint,
  overdue_count bigint,
  upcoming_count bigint,
  tracked_seconds bigint,
  planned_minutes bigint,
  daily_done jsonb
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_team_member(_team_id, auth.uid()) THEN
    RAISE EXCEPTION 'Not a team member' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  WITH members AS (
    SELECT tm.user_id, tm.role::text AS role,
           COALESCE(NULLIF(p.display_name, ''), 'Member') AS display_name,
           p.avatar_url
    FROM public.team_members tm
    LEFT JOIN public.profiles p ON p.id = tm.user_id
    WHERE tm.team_id = _team_id
  ),
  team_tasks AS (
    SELECT t.*
    FROM public.tasks t
    WHERE t.team_id = _team_id AND t.archived = false
  ),
  done AS (
    SELECT COALESCE(assignee_id, user_id) AS uid, COUNT(*) AS c
    FROM team_tasks
    WHERE completed = true
      AND completed_at >= _from AND completed_at < _to
    GROUP BY 1
  ),
  in_prog AS (
    SELECT COALESCE(assignee_id, user_id) AS uid, COUNT(*) AS c
    FROM team_tasks
    WHERE completed = false AND status = 'in_progress'
    GROUP BY 1
  ),
  overdue AS (
    SELECT COALESCE(assignee_id, user_id) AS uid, COUNT(*) AS c
    FROM team_tasks
    WHERE completed = false
      AND scheduled_date IS NOT NULL
      AND scheduled_date < CURRENT_DATE
    GROUP BY 1
  ),
  upcoming AS (
    SELECT COALESCE(assignee_id, user_id) AS uid, COUNT(*) AS c
    FROM team_tasks
    WHERE completed = false
      AND scheduled_date IS NOT NULL
      AND scheduled_date >= _from::date
      AND scheduled_date <  _to::date
    GROUP BY 1
  ),
  planned AS (
    SELECT COALESCE(assignee_id, user_id) AS uid, COALESCE(SUM(duration_minutes),0)::bigint AS m
    FROM team_tasks
    WHERE scheduled_date IS NOT NULL
      AND scheduled_date >= _from::date
      AND scheduled_date <  _to::date
    GROUP BY 1
  ),
  tracked AS (
    SELECT te.user_id AS uid,
           COALESCE(SUM(te.duration_seconds), 0)::bigint AS s
    FROM public.time_entries te
    JOIN team_tasks tt ON tt.id = te.task_id
    WHERE te.started_at >= _from AND te.started_at < _to
    GROUP BY te.user_id
  ),
  daily AS (
    SELECT COALESCE(assignee_id, user_id) AS uid,
           jsonb_object_agg(d::date, c ORDER BY d) AS series
    FROM (
      SELECT COALESCE(assignee_id, user_id) AS uid_inner,
             date_trunc('day', completed_at) AS d,
             COUNT(*) AS c
      FROM team_tasks
      WHERE completed = true
        AND completed_at >= _from AND completed_at < _to
      GROUP BY 1, 2
    ) x
    GROUP BY uid
  )
  SELECT m.user_id, m.display_name, m.avatar_url, m.role,
         COALESCE(d.c, 0) AS done_count,
         COALESCE(ip.c, 0) AS in_progress_count,
         COALESCE(ov.c, 0) AS overdue_count,
         COALESCE(up.c, 0) AS upcoming_count,
         COALESCE(tr.s, 0) AS tracked_seconds,
         COALESCE(pl.m, 0) AS planned_minutes,
         COALESCE(da.series, '{}'::jsonb) AS daily_done
  FROM members m
  LEFT JOIN done d       ON d.uid  = m.user_id
  LEFT JOIN in_prog ip   ON ip.uid = m.user_id
  LEFT JOIN overdue ov   ON ov.uid = m.user_id
  LEFT JOIN upcoming up  ON up.uid = m.user_id
  LEFT JOIN tracked tr   ON tr.uid = m.user_id
  LEFT JOIN planned pl   ON pl.uid = m.user_id
  LEFT JOIN daily da     ON da.uid = m.user_id
  ORDER BY done_count DESC, m.display_name;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_team_stats(uuid, timestamptz, timestamptz) TO authenticated;


CREATE OR REPLACE FUNCTION public.get_team_activity(_team_id uuid, _limit int DEFAULT 30)
RETURNS TABLE(
  id uuid,
  task_id uuid,
  task_title text,
  actor_id uuid,
  actor_name text,
  actor_avatar text,
  field text,
  old_value text,
  new_value text,
  created_at timestamptz
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_team_member(_team_id, auth.uid()) THEN
    RAISE EXCEPTION 'Not a team member' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT h.id, h.task_id, t.title,
         h.user_id,
         COALESCE(NULLIF(p.display_name, ''), 'Someone'),
         p.avatar_url,
         h.field, h.old_value, h.new_value, h.created_at
  FROM public.task_history h
  JOIN public.tasks t   ON t.id = h.task_id
  LEFT JOIN public.profiles p ON p.id = h.user_id
  WHERE t.team_id = _team_id
  ORDER BY h.created_at DESC
  LIMIT GREATEST(1, LEAST(_limit, 200));
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_team_activity(uuid, int) TO authenticated;
