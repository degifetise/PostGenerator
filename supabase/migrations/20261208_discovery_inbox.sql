-- Scholarship discovery inbox, visible only to each authenticated user.
create table if not exists public.discovered_opportunities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  source_url text not null,
  organization text,
  country text,
  study_level text,
  funding_type text,
  deadline date,
  draft_content text not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  constraint unique_user_source_url unique (user_id, source_url)
);

create index if not exists discovered_opportunities_user_status_created_idx
  on public.discovered_opportunities (user_id, status, created_at desc);
create index if not exists discovered_opportunities_unread_pending_idx
  on public.discovered_opportunities (user_id, is_read)
  where status = 'pending' and is_read = false;

alter table public.discovered_opportunities enable row level security;

drop policy if exists "discovered_opportunities_select_own" on public.discovered_opportunities;
create policy "discovered_opportunities_select_own"
  on public.discovered_opportunities
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "discovered_opportunities_update_own" on public.discovered_opportunities;
create policy "discovered_opportunities_update_own"
  on public.discovered_opportunities
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "discovered_opportunities_delete_own" on public.discovered_opportunities;
create policy "discovered_opportunities_delete_own"
  on public.discovered_opportunities
  for delete to authenticated
  using ((select auth.uid()) = user_id);

grant select, update, delete on public.discovered_opportunities to authenticated;
grant usage on schema public to service_role;
grant select, insert on public.discovered_opportunities to service_role;
grant select on public.profiles, public.opportunities, public.templates to service_role;
grant select, insert on public.user_settings to service_role;
grant insert on public.generation_history to service_role;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'discovered_opportunities'
  ) then
    execute 'alter publication supabase_realtime add table public.discovered_opportunities';
  end if;
end
$$;
