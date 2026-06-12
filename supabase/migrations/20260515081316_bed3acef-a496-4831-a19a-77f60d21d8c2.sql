-- Roadmap public feature
create table if not exists public.roadmap_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  status text not null default 'planned' check (status in ('planned','in_progress','shipped')),
  category text not null default 'feature' check (category in ('feature','improvement','fix')),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.roadmap_votes (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.roadmap_items(id) on delete cascade,
  user_id uuid not null,
  created_at timestamptz not null default now(),
  unique (item_id, user_id)
);

create table if not exists public.roadmap_suggestions (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  user_id uuid not null,
  status text not null default 'pending' check (status in ('pending','reviewed','accepted','rejected')),
  created_at timestamptz not null default now()
);

alter table public.roadmap_items enable row level security;
alter table public.roadmap_votes enable row level security;
alter table public.roadmap_suggestions enable row level security;

-- Items: anyone can read, no public write
create policy "roadmap_items public read" on public.roadmap_items for select using (true);

-- Votes: anyone can read tallies; only authed user manages own votes
create policy "votes public read" on public.roadmap_votes for select using (true);
create policy "votes insert own" on public.roadmap_votes for insert with check (auth.uid() = user_id);
create policy "votes delete own" on public.roadmap_votes for delete using (auth.uid() = user_id);

-- Suggestions: only the author can read their suggestion; insert if authed
create policy "suggestions read own" on public.roadmap_suggestions for select using (auth.uid() = user_id);
create policy "suggestions insert own" on public.roadmap_suggestions for insert with check (auth.uid() = user_id);

-- Seed
insert into public.roadmap_items (title, description, status, category, sort_order) values
('Native iOS & Android apps','Real native apps with offline-first sync, voice capture and widgets.','planned','feature',10),
('Two-way Google Calendar sync','Edit and create events from Sotas, not just read.','in_progress','feature',20),
('Recurring tasks','Daily/weekly/monthly rules with smart skip on holidays.','planned','feature',30),
('Team workspaces','Shared projects, mentions and assignments without enterprise bloat.','planned','feature',40),
('AI weekly review','Friday recap: what shipped, what slipped, what to plan next week.','planned','feature',50),
('Notion & Todoist importers','One-click import of your existing tasks and notes.','planned','improvement',60),
('Slash commands in editor','/today, /priority, /due — type instead of clicking.','in_progress','improvement',70),
('Dark mode polish','Re-tuned tokens, sharper shadows and AMOLED variant.','shipped','improvement',80),
('Keyboard shortcut help (?)','Discoverable cheat-sheet from anywhere in the app.','shipped','feature',90),
('AI Plan my day','Schedules your inbox + today around real meetings.','shipped','feature',100);