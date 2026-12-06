-- =====================================================================
-- EAGLE AI POST STUDIO — Migration 3 of 3: search view + grants.
-- Requires migrations 1 and 2.
--
-- post_search flattens a post together with its opportunity metadata so the
-- Saved Posts page can search and filter on ONE flat list of columns.
-- security_invoker = true makes the view run with the CALLER's permissions,
-- so Row Level Security on posts/opportunities still applies (users only ever
-- see their own rows). Requires PostgreSQL 15+ (all current Supabase projects).
-- =====================================================================

create or replace view public.post_search
with (security_invoker = true) as
select
  p.id,
  p.user_id,
  p.title,
  p.content,
  p.source_text,
  p.language,
  p.style,
  p.template_id,
  p.ai_model,
  p.created_at,
  p.updated_at,
  p.opportunity_id,
  o.university,
  o.organization,
  o.country,
  o.scholarship_name,
  o.program_name,
  o.scholarship_type,
  o.duration,
  o.application_link,
  o.deadline_date,
  o.deadline_at,
  o.deadline_has_time
from public.posts p
left join public.opportunities o on o.id = p.opportunity_id;

revoke all on public.post_search from anon;
grant select on public.post_search to authenticated;

-- Make sure signed-in users can use the tables (RLS still limits the rows).
grant select, insert, update, delete on
  public.profiles, public.templates, public.user_settings,
  public.opportunities, public.posts, public.generation_history
to authenticated;

-- Anonymous (not signed in) visitors get nothing.
revoke all on
  public.profiles, public.templates, public.user_settings,
  public.opportunities, public.posts, public.generation_history
from anon;
