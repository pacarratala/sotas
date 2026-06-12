create table if not exists public.task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null,
  user_id uuid not null,
  body text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint task_comments_body_length check (char_length(body) between 1 and 2000)
);

create index if not exists task_comments_task_id_idx on public.task_comments(task_id, created_at asc);

alter table public.task_comments enable row level security;

create policy "task_comments_select_own"
  on public.task_comments for select
  using (auth.uid() = user_id);

create policy "task_comments_insert_own"
  on public.task_comments for insert
  with check (auth.uid() = user_id);

create policy "task_comments_update_own"
  on public.task_comments for update
  using (auth.uid() = user_id);

create policy "task_comments_delete_own"
  on public.task_comments for delete
  using (auth.uid() = user_id);

create trigger task_comments_set_updated_at
  before update on public.task_comments
  for each row
  execute function public.set_updated_at();
