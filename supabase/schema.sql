-- Run this entire script in the Supabase SQL Editor (Dashboard -> SQL Editor -> New query).
-- It creates per-user cloud persistence tables with strict Row-Level Security (RLS)
-- so each logged-in user can only access their own tracker status and study workspace metadata.

-- 1. Tracker Settings (plan dates, consistency start date, spaced-revision intervals)
create table if not exists public.tracker_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  settings jsonb not null,
  updated_at timestamptz not null default now()
);

-- 2. Subjects
create table if not exists public.tracker_subjects (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  sort_order integer not null default 0,
  archived boolean not null default false,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists idx_tracker_subjects_user_order
  on public.tracker_subjects (user_id, sort_order);

-- 3. Syllabus Topics (1,988 baseline + custom topics)
create table if not exists public.tracker_topics (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  subject_id text not null,
  sort_order integer not null default 0,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists idx_tracker_topics_user_subject_order
  on public.tracker_topics (user_id, subject_id, sort_order);

-- 4. 12-Week Plan
create table if not exists public.tracker_weekly_plan (
  user_id uuid not null references auth.users(id) on delete cascade,
  week_number integer not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, week_number)
);

-- 5. 30-Day Consistency Grid
create table if not exists public.tracker_consistency (
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id text not null,
  date text not null,
  completed boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (user_id, subject_id, date)
);

-- 6. Daily Planned Tasks
create table if not exists public.tracker_daily_tasks (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  date text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists idx_tracker_daily_tasks_user_date
  on public.tracker_daily_tasks (user_id, date);

-- 7. Daily Goals
create table if not exists public.tracker_daily_goals (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- 8. Study Sessions
create table if not exists public.tracker_study_sessions (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  date text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists idx_tracker_study_sessions_user_date
  on public.tracker_study_sessions (user_id, date);

-- 9. Study Workspace Metadata (folders, notes, links, bookmarks, and local-file index; binary files stay local)
create table if not exists public.workspace_resources (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  kind text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- 10. Study Workspace PDF Annotations
create table if not exists public.workspace_annotations (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  resource_id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- 11. User UI & Focus Workspace Preferences (theme, focus timer minutes, open tabs/pages)
create table if not exists public.workspace_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  tracker_theme text,
  focus_preferences jsonb not null default '{}'::jsonb,
  focus_sessions jsonb not null default '{}'::jsonb,
  focus_layout jsonb not null default '{}'::jsonb,
  local_folder_hint text,
  updated_at timestamptz not null default now()
);

-- Enable Row-Level Security (RLS) on all tables
alter table public.tracker_settings enable row level security;
alter table public.tracker_subjects enable row level security;
alter table public.tracker_topics enable row level security;
alter table public.tracker_weekly_plan enable row level security;
alter table public.tracker_consistency enable row level security;
alter table public.tracker_daily_tasks enable row level security;
alter table public.tracker_daily_goals enable row level security;
alter table public.tracker_study_sessions enable row level security;
alter table public.workspace_resources enable row level security;
alter table public.workspace_annotations enable row level security;
alter table public.workspace_preferences enable row level security;

-- Create per-user policies (drop first so re-running the script is safe)
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'tracker_settings',
    'tracker_subjects',
    'tracker_topics',
    'tracker_weekly_plan',
    'tracker_consistency',
    'tracker_daily_tasks',
    'tracker_daily_goals',
    'tracker_study_sessions',
    'workspace_resources',
    'workspace_annotations',
    'workspace_preferences'
  ]
  loop
    execute format('drop policy if exists "Users manage own %1$s" on public.%1$s;', tbl);
    execute format(
      'create policy "Users manage own %1$s" on public.%1$s for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);',
      tbl
    );
  end loop;
end $$;
