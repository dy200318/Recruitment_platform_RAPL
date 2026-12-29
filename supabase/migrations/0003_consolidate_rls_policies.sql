-- =============================================================================
-- Right Advisors — Stage B Migration 0003: Consolidate Permissive RLS Policies
--
-- Resolves all 6 Supabase Performance Advisor `multiple_permissive_policies`
-- warnings on `applications`, `candidates`, `consent_records`, and
-- `parsed_resumes` without altering effective access rules.
--
-- Pattern: replace overlapping `FOR ALL` + `self_*` policies with one explicit
-- policy per role/action, wrapping `auth.uid()` and `current_agency_id()` in
-- `(select ...)` for initPlan caching.
--
-- NOTE: Review & test against `supabase/tests/rls_checklist.sql` (inside
-- BEGIN ... ROLLBACK) before applying to production.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. public.applications (SELECT was overlapping: recruiter_all + self_read)
-- -----------------------------------------------------------------------------
drop policy if exists "applications_recruiter_all" on public.applications;
drop policy if exists "applications_self_read" on public.applications;

create policy "applications_select"
  on public.applications for select
  to authenticated
  using (
    agency_id = (select public.current_agency_id())
    or exists (
      select 1 from public.candidates c
      where c.id = candidate_id
        and c.auth_user_id = (select auth.uid())
    )
  );

create policy "applications_recruiter_insert"
  on public.applications for insert
  to authenticated
  with check (agency_id = (select public.current_agency_id()));

create policy "applications_recruiter_update"
  on public.applications for update
  to authenticated
  using (agency_id = (select public.current_agency_id()))
  with check (agency_id = (select public.current_agency_id()));

create policy "applications_recruiter_delete"
  on public.applications for delete
  to authenticated
  using (agency_id = (select public.current_agency_id()));

-- -----------------------------------------------------------------------------
-- 2. public.candidates (SELECT & UPDATE overlapped: recruiter_all + self_*)
-- -----------------------------------------------------------------------------
drop policy if exists "candidates_recruiter_all" on public.candidates;
drop policy if exists "candidates_self_read" on public.candidates;
drop policy if exists "candidates_self_update" on public.candidates;

create policy "candidates_select"
  on public.candidates for select
  to authenticated
  using (
    agency_id = (select public.current_agency_id())
    or auth_user_id = (select auth.uid())
  );

create policy "candidates_recruiter_insert"
  on public.candidates for insert
  to authenticated
  with check (agency_id = (select public.current_agency_id()));

-- Note: enforce immutable `agency_id` for self-updates via API route or trigger
-- so candidate updates cannot move rows across tenants.
create policy "candidates_update"
  on public.candidates for update
  to authenticated
  using (
    agency_id = (select public.current_agency_id())
    or auth_user_id = (select auth.uid())
  )
  with check (
    agency_id = (select public.current_agency_id())
    or auth_user_id = (select auth.uid())
  );

create policy "candidates_recruiter_delete"
  on public.candidates for delete
  to authenticated
  using (agency_id = (select public.current_agency_id()));

-- -----------------------------------------------------------------------------
-- 3. public.consent_records (SELECT overlapped: recruiter_read + self_read)
-- -----------------------------------------------------------------------------
drop policy if exists "consent_recruiter_read" on public.consent_records;
drop policy if exists "consent_self_read" on public.consent_records;

create policy "consent_select"
  on public.consent_records for select
  to authenticated
  using (
    agency_id = (select public.current_agency_id())
    or exists (
      select 1 from public.candidates c
      where c.id = candidate_id
        and c.auth_user_id = (select auth.uid())
    )
  );

-- -----------------------------------------------------------------------------
-- 4. public.parsed_resumes (SELECT & INSERT overlapped: recruiter_all + self_*)
-- -----------------------------------------------------------------------------
drop policy if exists "parsed_resumes_recruiter_all" on public.parsed_resumes;
drop policy if exists "parsed_resumes_self_read" on public.parsed_resumes;
drop policy if exists "parsed_resumes_self_insert" on public.parsed_resumes;

create policy "parsed_resumes_select"
  on public.parsed_resumes for select
  to authenticated
  using (
    agency_id = (select public.current_agency_id())
    or exists (
      select 1 from public.candidates c
      where c.id = candidate_id
        and c.auth_user_id = (select auth.uid())
    )
  );

create policy "parsed_resumes_insert"
  on public.parsed_resumes for insert
  to authenticated
  with check (
    agency_id = (select public.current_agency_id())
    or exists (
      select 1 from public.candidates c
      where c.id = candidate_id
        and c.auth_user_id = (select auth.uid())
    )
  );

create policy "parsed_resumes_recruiter_update"
  on public.parsed_resumes for update
  to authenticated
  using (agency_id = (select public.current_agency_id()))
  with check (agency_id = (select public.current_agency_id()));

create policy "parsed_resumes_recruiter_delete"
  on public.parsed_resumes for delete
  to authenticated
  using (agency_id = (select public.current_agency_id()));

commit;
