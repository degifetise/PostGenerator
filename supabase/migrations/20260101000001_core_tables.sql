-- =====================================================================
-- EAGLE AI POST STUDIO — Migration 1 of 3: helpers, profiles, templates,
-- user_settings.
-- Run the three migration files IN ORDER in the Supabase SQL Editor.
-- =====================================================================

-- Shared trigger function: keeps updated_at current on every UPDATE.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- profiles (one row per auth user)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text,
  full_name   text check (full_name is null or char_length(full_name) <= 120),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own" on public.profiles
  for delete to authenticated using ((select auth.uid()) = id);

-- ---------------------------------------------------------------------
-- templates (saved instruction sets; separate from temporary instructions)
-- ---------------------------------------------------------------------
create table if not exists public.templates (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  name           text not null check (char_length(name) between 1 and 100),
  description    text check (description is null or char_length(description) <= 500),
  post_structure text check (post_structure is null or char_length(post_structure) <= 4000),
  writing_style  text check (writing_style is null or char_length(writing_style) <= 2000),
  instructions   text check (instructions is null or char_length(instructions) <= 4000),
  is_default     boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists templates_user_idx on public.templates (user_id, created_at desc);
-- At most ONE default template per user.
create unique index if not exists templates_one_default_per_user
  on public.templates (user_id) where is_default;

drop trigger if exists templates_set_updated_at on public.templates;
create trigger templates_set_updated_at
  before update on public.templates
  for each row execute function public.set_updated_at();

alter table public.templates enable row level security;

drop policy if exists "templates_select_own" on public.templates;
create policy "templates_select_own" on public.templates
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "templates_insert_own" on public.templates;
create policy "templates_insert_own" on public.templates
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "templates_update_own" on public.templates;
create policy "templates_update_own" on public.templates
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "templates_delete_own" on public.templates;
create policy "templates_delete_own" on public.templates
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------
-- user_settings (saved default instructions + app preferences)
-- NOTE: no API keys are stored here. The Gemini key lives in backend/.env.
-- The column defaults below mirror backend/app/models/defaults.py.
-- ---------------------------------------------------------------------
create table if not exists public.user_settings (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null unique references auth.users (id) on delete cascade,
  preferred_language    text not null default 'auto' check (preferred_language in ('auto', 'en', 'am')),
  timezone              text not null default 'Africa/Addis_Ababa',
  default_post_style    text not null default 'standard' check (default_post_style in ('compact', 'standard', 'detailed')),
  use_emojis            boolean not null default true,
  emoji_preferences     text not null default 'Use relevant emojis for section headings and bullets, at most one per line.',
  brand_footer_enabled  boolean not null default true,
  brand_footer          text not null default E'📢 FREE SCHOLARSHIP UPDATES\nFollow our channel for new scholarships and opportunities.\n\n🦅 EAGLE PATHWAY GLOBAL – Dream Big. We Guide You There.',
  hashtag_instructions  text not null default 'Add 4-8 relevant hashtags at the end (country, university, study level, #Scholarship, #EaglePathwayGlobal).',
  writing_style         text not null default 'Professional, warm and motivating. Short sentences that are easy to scan on a phone.',
  post_structure        text not null default E'1. Attention-grabbing headline\n2. University or organization\n3. Scholarship or program name\n4. Duration\n5. Eligibility\n6. Funding benefits\n7. Academic requirements\n8. Important application information\n9. Deadline\n10. Official application link\n11. FREE SCHOLARSHIP UPDATES promotional section\n12. EAGLE PATHWAY GLOBAL – Dream Big. We Guide You There.\n13. Relevant hashtags',
  custom_instructions   text not null default '',
  temperature           numeric(3, 2) not null default 0.40 check (temperature between 0 and 1),
  auto_generate         boolean not null default true,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint user_settings_lengths check (
    char_length(emoji_preferences) <= 1000 and char_length(brand_footer) <= 2000 and
    char_length(hashtag_instructions) <= 1000 and char_length(writing_style) <= 2000 and
    char_length(post_structure) <= 4000 and char_length(custom_instructions) <= 4000
  )
);

drop trigger if exists user_settings_set_updated_at on public.user_settings;
create trigger user_settings_set_updated_at
  before update on public.user_settings
  for each row execute function public.set_updated_at();

alter table public.user_settings enable row level security;

drop policy if exists "user_settings_select_own" on public.user_settings;
create policy "user_settings_select_own" on public.user_settings
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "user_settings_insert_own" on public.user_settings;
create policy "user_settings_insert_own" on public.user_settings
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "user_settings_update_own" on public.user_settings;
create policy "user_settings_update_own" on public.user_settings
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "user_settings_delete_own" on public.user_settings;
create policy "user_settings_delete_own" on public.user_settings
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------
-- New-user trigger: create the profile and default settings automatically.
-- SECURITY DEFINER lets it write even though the new user has no session yet.
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, new.raw_user_meta_data ->> 'full_name')
  on conflict (id) do nothing;

  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Back-fill profiles/settings for users that signed up before this migration.
insert into public.profiles (id, email)
select u.id, u.email from auth.users u
on conflict (id) do nothing;

insert into public.user_settings (user_id)
select u.id from auth.users u
on conflict (user_id) do nothing;
