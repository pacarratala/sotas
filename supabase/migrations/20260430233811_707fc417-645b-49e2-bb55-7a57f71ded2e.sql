
-- Task change history
create table if not exists public.task_history (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null,
  user_id uuid not null,
  field text not null,
  old_value text,
  new_value text,
  created_at timestamptz not null default now()
);

create index if not exists task_history_task_id_idx on public.task_history(task_id, created_at desc);
create index if not exists task_history_user_id_idx on public.task_history(user_id);

alter table public.task_history enable row level security;

create policy "task_history_select_own"
  on public.task_history for select
  using (auth.uid() = user_id);

create policy "task_history_insert_own"
  on public.task_history for insert
  with check (auth.uid() = user_id);

-- Trigger function to record changes on tasks
create or replace function public.log_task_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := new.user_id;
begin
  if new.title is distinct from old.title then
    insert into public.task_history(task_id, user_id, field, old_value, new_value)
    values (new.id, uid, 'title', old.title, new.title);
  end if;
  if new.description is distinct from old.description then
    insert into public.task_history(task_id, user_id, field, old_value, new_value)
    values (new.id, uid, 'description', old.description, new.description);
  end if;
  if new.scheduled_date is distinct from old.scheduled_date then
    insert into public.task_history(task_id, user_id, field, old_value, new_value)
    values (new.id, uid, 'scheduled_date', old.scheduled_date::text, new.scheduled_date::text);
  end if;
  if new.scheduled_time is distinct from old.scheduled_time then
    insert into public.task_history(task_id, user_id, field, old_value, new_value)
    values (new.id, uid, 'scheduled_time', old.scheduled_time::text, new.scheduled_time::text);
  end if;
  if new.duration_minutes is distinct from old.duration_minutes then
    insert into public.task_history(task_id, user_id, field, old_value, new_value)
    values (new.id, uid, 'duration_minutes', old.duration_minutes::text, new.duration_minutes::text);
  end if;
  if new.priority is distinct from old.priority then
    insert into public.task_history(task_id, user_id, field, old_value, new_value)
    values (new.id, uid, 'priority', old.priority::text, new.priority::text);
  end if;
  if new.project_id is distinct from old.project_id then
    insert into public.task_history(task_id, user_id, field, old_value, new_value)
    values (new.id, uid, 'project_id', old.project_id::text, new.project_id::text);
  end if;
  if new.bucket is distinct from old.bucket then
    insert into public.task_history(task_id, user_id, field, old_value, new_value)
    values (new.id, uid, 'bucket', old.bucket::text, new.bucket::text);
  end if;
  if new.completed is distinct from old.completed then
    insert into public.task_history(task_id, user_id, field, old_value, new_value)
    values (new.id, uid, 'completed', old.completed::text, new.completed::text);
  end if;
  return new;
end;
$$;

drop trigger if exists tasks_log_changes on public.tasks;
create trigger tasks_log_changes
  after update on public.tasks
  for each row
  execute function public.log_task_change();
