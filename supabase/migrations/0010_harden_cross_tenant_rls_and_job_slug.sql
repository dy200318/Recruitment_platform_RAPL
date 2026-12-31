-- =============================================================================
-- Right Advisors — Stage B Migration 0010: Cross-Tenant RLS Hardening & Job Lookup
--
-- Fixes High #2 and enables Medium #7 (prepared for review; not auto-applied):
--   1. Tightens `interviews_recruiter_insert` and `interviews_recruiter_update`
--      so referenced `application_id` MUST belong to the recruiter's agency.
--   2. Tightens `deletion_requests_insert` so recruiter and candidate inserts
--      cannot forge a mismatched `agency_id` for a `candidate_id`.
--   3. Adds `public.get_open_job_by_slug(p_slug text)` so GET /api/v1/jobs/[id]
--      never truncates at 100 open jobs.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Harden public.interviews cross-tenant FK checks
-- -----------------------------------------------------------------------------
drop policy if exists "interviews_recruiter_insert" on public.interviews;
create policy "interviews_recruiter_insert"
  on public.interviews for insert
  to authenticated
  with check (
    agency_id = (select public.current_agency_id())
    and exists (
      select 1
      from public.applications a
      where a.id = application_id
        and a.agency_id = (select public.current_agency_id())
    )
  );

drop policy if exists "interviews_recruiter_update" on public.interviews;
create policy "interviews_recruiter_update"
  on public.interviews for update
  to authenticated
  using (agency_id = (select public.current_agency_id()))
  with check (
    agency_id = (select public.current_agency_id())
    and exists (
      select 1
      from public.applications a
      where a.id = application_id
        and a.agency_id = (select public.current_agency_id())
    )
  );

-- -----------------------------------------------------------------------------
-- 2. Harden public.deletion_requests cross-tenant agency/candidate binding
-- -----------------------------------------------------------------------------
drop policy if exists "deletion_requests_insert" on public.deletion_requests;
create policy "deletion_requests_insert"
  on public.deletion_requests for insert
  to authenticated
  with check (
    (
      agency_id = (select public.current_agency_id())
      and exists (
        select 1
        from public.candidates c
        where c.id = candidate_id
          and c.agency_id = (select public.current_agency_id())
      )
    )
    or exists (
      select 1
      from public.candidates c
      where c.id = candidate_id
        and c.agency_id = deletion_requests.agency_id
        and c.auth_user_id = (select auth.uid())
    )
  );

-- -----------------------------------------------------------------------------
-- 3. Direct public open-job lookup by slug (avoids 100-row cap)
-- -----------------------------------------------------------------------------
create or replace function public.get_open_job_by_slug(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', j.slug,
    'title', j.title,
    'category', j.category,
    'location', j.location,
    'openings', j.openings,
    'joinedCount', stats.joined_count,
    'remainingOpenings', greatest(j.openings - stats.joined_count, 0),
    'compensation', j.compensation,
    'summary', j.summary,
    'clientName', cl.name,
    'createdAt', j.created_at
  )
  from public.jobs j
  join public.clients cl on cl.id = j.client_id
  cross join lateral (
    select count(*)::integer as joined_count
    from public.applications a
    where a.job_id = j.id
      and a.stage = 'joined'
  ) stats
  where j.slug = trim(coalesce(p_slug, ''))
    and j.status = 'open'
    and stats.joined_count < j.openings
  limit 1;
$$;

revoke all on function public.get_open_job_by_slug(text) from public;
grant execute on function public.get_open_job_by_slug(text) to anon, authenticated;
