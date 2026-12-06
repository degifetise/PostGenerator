-- =====================================================================
-- EAGLE AI POST STUDIO — Migration 2 of 3: opportunities, posts,
-- generation_history (with indexes + Row Level Security).
-- Requires migration 1 (uses public.set_updated_at and public.templates).
--
-- Timezone strategy
--   * deadline_at   : exact moment, stored in UTC (timestamptz). Only set when
--                     the deadline has a time of day (deadline_has_time = true).
--   * deadline_date : the calendar date of the deadline in the user's own
--                     timezone. Always set when a deadline exists. Date-only
--                     deadlines last until the end of that day (user timezone).
-- =====================================================================

-- ---------------------------------------------------------------------
-- opportunities (structured scholarship metadata used for search/filters)
-- ---------------------------------------------------------------------
create table if not exists public.opportunities (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references auth.users (id) on delete cascade,
  university         text check (university is null or char_length(university) <= 200),
  organization       text check (organization is null or char_length(organization) <= 200),
  country            text check (country is null or char_length(country) <= 100),
  scholarship_name   text check (scholarship_name is null or char_length(scholarship_name) <= 300),
  program_name       text check (program_name is null or char_length(program_name) <= 300),
  scholarship_type   text check (scholarship_type is null or char_length(scholarship_type) <= 100),
  duration           text check (duration is null or char_length(duration) <= 100),
  application_link   text check (application_link is null or char_length(application_link) <= 1000),
  deadline_date      date,
  deadline_at        timestamptz,
  deadline_has_time  boolean not null default false,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint opportunities_deadline_consistency check (
    (deadline_has_time = false) or (deadline_at is not null and deadline_date is not null)
  ),
  constraint opportunities_no_time_without_date check (
    deadline_at is null or deadline_date is not null
  )
);

create index if not exists opportunities_user_deadline_idx on public.opportunities (user_id, deadline_date);
create index if not exists opportunities_user_country_idx on public.opportunities (user_id, country);
create index if not exists opportunities_user_university_idx on public.opportunities (user_id, university);

drop trigger if exists opportunities_set_updated_at on public.opportunities;
create trigger opportunities_set_updated_at
  before update on public.opportunities
  for each row execute function public.set_updated_at();

alter table public.opportunities enable row level security;

drop policy if exists "opportunities_select_own" on public.opportunities;
create policy "opportunities_select_own" on public.opportunities
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "opportunities_insert_own" on public.opportunities;
create policy "opportunities_insert_own" on public.opportunities
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "opportunities_update_own" on public.opportunities;
create policy "opportunities_update_own" on public.opportunities
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "opportunities_delete_own" on public.opportunities;
create policy "opportunities_delete_own" on public.opportunities
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------
-- posts (saved Telegram posts)
-- ---------------------------------------------------------------------
create table if not exists public.posts (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  opportunity_id  uuid references public.opportunities (id) on delete set null,
  template_id     uuid references public.templates (id) on delete set null,
  title           text not null check (char_length(title) between 1 and 300),
  content         text not null check (char_length(content) between 1 and 20000),
  source_text     text check (source_text is null or char_length(source_text) <= 20000),
  language        text not null default 'en' check (language in ('en', 'am')),
  style           text not null default 'standard' check (style in ('compact', 'standard', 'detailed')),
  ai_model        text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists posts_user_created_idx on public.posts (user_id, created_at desc);
create index if not exists posts_user_updated_idx on public.posts (user_id, updated_at desc);
create index if not exists posts_user_language_idx on public.posts (user_id, language);
create index if not exists posts_opportunity_idx on public.posts (opportunity_id);

drop trigger if exists posts_set_updated_at on public.posts;
create trigger posts_set_updated_at
  before update on public.posts
  for each row execute function public.set_updated_at();

alter table public.posts enable row level security;

drop policy if exists "posts_select_own" on public.posts;
create policy "posts_select_own" on public.posts
  for select to authenticated using ((select auth.uid()) = user_id);

-- The WITH CHECK clauses also stop a user from pointing a post at someone
-- else's opportunity or template.
drop policy if exists "posts_insert_own" on public.posts;
create policy "posts_insert_own" on public.posts
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (opportunity_id is null or exists (
          select 1 from public.opportunities o
          where o.id = opportunity_id and o.user_id = (select auth.uid())))
    and (template_id is null or exists (
          select 1 from public.templates t
          where t.id = template_id and t.user_id = (select auth.uid())))
  );

drop policy if exists "posts_update_own" on public.posts;
create policy "posts_update_own" on public.posts
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (opportunity_id is null or exists (
          select 1 from public.opportunities o
          where o.id = opportunity_id and o.user_id = (select auth.uid())))
    and (template_id is null or exists (
          select 1 from public.templates t
          where t.id = template_id and t.user_id = (select auth.uid())))
  );

drop policy if exists "posts_delete_own" on public.posts;
create policy "posts_delete_own" on public.posts
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------
-- generation_history (every AI generation, saved or not)
-- ---------------------------------------------------------------------
create table if not exists public.generation_history (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users (id) on delete cascade,
  post_id           uuid references public.posts (id) on delete set null,
  source_text       text not null check (char_length(source_text) <= 20000),
  output_text       text not null check (char_length(output_text) <= 20000),
  instructions_used jsonb not null default '{}'::jsonb,
  language          text not null default 'en' check (language in ('en', 'am')),
  ai_model          text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists generation_history_user_created_idx
  on public.generation_history (user_id, created_at desc);
create index if not exists generation_history_post_idx on public.generation_history (post_id);

drop trigger if exists generation_history_set_updated_at on public.generation_history;
create trigger generation_history_set_updated_at
  before update on public.generation_history
  for each row execute function public.set_updated_at();

alter table public.generation_history enable row level security;

drop policy if exists "generation_history_select_own" on public.generation_history;
create policy "generation_history_select_own" on public.generation_history
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "generation_history_insert_own" on public.generation_history;
create policy "generation_history_insert_own" on public.generation_history
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (post_id is null or exists (
          select 1 from public.posts p
          where p.id = post_id and p.user_id = (select auth.uid())))
  );

drop policy if exists "generation_history_update_own" on public.generation_history;
create policy "generation_history_update_own" on public.generation_history
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (post_id is null or exists (
          select 1 from public.posts p
          where p.id = post_id and p.user_id = (select auth.uid())))
  );

drop policy if exists "generation_history_delete_own" on public.generation_history;
create policy "generation_history_delete_own" on public.generation_history
  for delete to authenticated using ((select auth.uid()) = user_id);
