-- =============================================================================
-- Right Advisors — Stage B RLS & Cross-Tenant Isolation Verification Suite
-- Run in Supabase SQL Editor AFTER applying migrations 0001–0010.
-- Wrapped inside BEGIN ... ROLLBACK so zero test rows persist.
-- =============================================================================

begin;

-- 1. Confirm RLS is enabled on EVERY domain table (18/18)
do $$
declare
  v_count integer;
begin
  select count(*) into v_count
  from pg_tables
  where schemaname = 'public'
    and rowsecurity = true
    and tablename in (
      'pipeline_stages', 'agencies', 'recruiters', 'clients', 'jobs',
      'candidates', 'parsed_resumes', 'consent_records', 'applications',
      'stage_history', 'notes', 'shortlists', 'shortlist_items', 'notifications',
      'interviews', 'outbox_events', 'audit_logs', 'deletion_requests'
    );
  if v_count <> 18 then
    raise exception 'FAIL: Expected 18 RLS-enabled tables, found %', v_count;
  end if;
  raise notice 'PASS: 18/18 public tables have RLS enabled';
end $$;

-- 2. Confirm private `resumes` bucket is NOT public and enforces 5 MB limit
do $$
declare
  v_public boolean;
  v_limit bigint;
begin
  select public, file_size_limit into v_public, v_limit
  from storage.buckets
  where id = 'resumes';
  if v_public is distinct from false or v_limit is distinct from 5242880 then
    raise exception 'FAIL: resumes bucket misconfigured (public=%, limit=%)', v_public, v_limit;
  end if;
  raise notice 'PASS: resumes bucket is private with 5 MB limit';
end $$;

-- 3. Confirm append-only triggers exist on stage_history, consent_records & audit_logs
do $$
declare
  v_count integer;
begin
  select count(*) into v_count
  from pg_trigger
  where tgname in (
    'trg_stage_history_append_only',
    'trg_consent_records_append_only',
    'trg_audit_logs_append_only'
  );
  if v_count <> 3 then
    raise exception 'FAIL: Expected 3 append-only triggers, found %', v_count;
  end if;
  raise notice 'PASS: 3/3 append-only triggers active';
end $$;

-- 4. Seed 2 isolated synthetic agencies, recruiters, candidates, jobs, notes
insert into auth.users (id, aud, role, email)
values
  ('11111111-1111-1111-1111-111111111101', 'authenticated', 'authenticated', 'rls-rec-a@example.test'),
  ('22222222-2222-2222-2222-222222222201', 'authenticated', 'authenticated', 'rls-rec-b@example.test'),
  ('11111111-1111-1111-1111-111111111102', 'authenticated', 'authenticated', 'rls-cand-a@example.test'),
  ('22222222-2222-2222-2222-222222222202', 'authenticated', 'authenticated', 'rls-cand-b@example.test')
on conflict (id) do nothing;

insert into public.agencies (id, name, slug)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'RLS Test Agency A', 'rls-test-agency-a'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'RLS Test Agency B', 'rls-test-agency-b');

insert into public.recruiters (id, agency_id, auth_user_id, full_name, email, role, initials)
values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111101', 'Rec A', 'rls-rec-a@example.test', 'admin', 'RA'),
  ('bbbbbbbb-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222201', 'Rec B', 'rls-rec-b@example.test', 'admin', 'RB');

insert into public.clients (id, agency_id, name, country, sector, contact_name, contact_email)
values
  ('aaaaaaaa-0000-0000-0000-000000000010', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Client A', 'IN', 'IT', 'Lead A', 'client-a@example.test'),
  ('bbbbbbbb-0000-0000-0000-000000000010', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Client B', 'DE', 'Health', 'Lead B', 'client-b@example.test');

insert into public.jobs (id, agency_id, client_id, assigned_recruiter_id, slug, title, category, location, openings)
values
  ('aaaaaaaa-0000-0000-0000-000000000020', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaaaaaa-0000-0000-0000-000000000010', 'aaaaaaaa-0000-0000-0000-000000000001', 'rls-job-a', 'Job A', 'IT', 'Pune', 1),
  ('bbbbbbbb-0000-0000-0000-000000000020', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bbbbbbbb-0000-0000-0000-000000000010', 'bbbbbbbb-0000-0000-0000-000000000001', 'rls-job-b', 'Job B', 'Health', 'Hamburg', 1);

insert into public.candidates (id, agency_id, auth_user_id, full_name, email)
values
  ('aaaaaaaa-0000-0000-0000-000000000030', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111102', 'Cand A', 'rls-cand-a@example.test'),
  ('bbbbbbbb-0000-0000-0000-000000000030', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222202', 'Cand B', 'rls-cand-b@example.test');

insert into public.applications (id, agency_id, job_id, candidate_id, stage)
values
  ('aaaaaaaa-0000-0000-0000-000000000040', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaaaaaa-0000-0000-0000-000000000020', 'aaaaaaaa-0000-0000-0000-000000000030', 'sourced'),
  ('bbbbbbbb-0000-0000-0000-000000000040', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bbbbbbbb-0000-0000-0000-000000000020', 'bbbbbbbb-0000-0000-0000-000000000030', 'sourced');

insert into public.notes (id, agency_id, application_id, author_id, author_name, body)
values
  ('aaaaaaaa-0000-0000-0000-000000000050', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaaaaaa-0000-0000-0000-000000000040', 'aaaaaaaa-0000-0000-0000-000000000001', 'Rec A', 'Secret note A'),
  ('bbbbbbbb-0000-0000-0000-000000000050', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bbbbbbbb-0000-0000-0000-000000000040', 'bbbbbbbb-0000-0000-0000-000000000001', 'Rec B', 'Secret note B');

insert into public.consent_records (id, agency_id, candidate_id, consent_version)
values
  ('aaaaaaaa-0000-0000-0000-000000000060', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaaaaaa-0000-0000-0000-000000000030', 'consent-v1.0'),
  ('bbbbbbbb-0000-0000-0000-000000000060', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bbbbbbbb-0000-0000-0000-000000000030', 'consent-v1.0');

-- 5. Anonymous role MUST be blocked from private tables (revoked grants since 0007 + RLS)
set local role anon;
do $$
declare
  v_blocked boolean := false;
  v_tbl text;
  v_row_count integer;
begin
  foreach v_tbl in array array[
    'candidates', 'notes', 'applications', 'notifications',
    'shortlists', 'interviews', 'outbox_events', 'audit_logs', 'deletion_requests',
    'pipeline_stages'
  ] loop
    v_blocked := false;
    begin
      execute format('select count(*) from public.%I', v_tbl) into v_row_count;
      if v_row_count = 0 then
        v_blocked := true;
      end if;
    exception
      when insufficient_privilege then
        v_blocked := true;
    end;
    if not v_blocked then
      raise exception 'FAIL: anon read private rows from %!', v_tbl;
    end if;
  end loop;

  v_blocked := false;
  begin
    perform public.move_application_stage('aaaaaaaa-0000-0000-0000-000000000040', 'screened', 1, 'should fail');
  exception
    when insufficient_privilege then
      v_blocked := true;
  end;

  if not v_blocked then
    raise exception 'FAIL: anon executed move_application_stage!';
  end if;
  raise notice 'PASS: anon blocked from private tables & move_application_stage';
end $$;

-- 6. Recruiter A MUST see ONLY Agency A rows (0 Agency B rows) and cannot mutate Agency B
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111101","role":"authenticated"}', true);
do $$
declare
  v_updated integer;
  v_blocked boolean := false;
begin
  if (select count(*) from public.pipeline_stages) < 9 then
    raise exception 'FAIL: authenticated recruiter could not read pipeline_stages metadata!';
  end if;

  if (select count(*) from public.candidates where agency_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb') <> 0
    or (select count(*) from public.applications where agency_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb') <> 0
    or (select count(*) from public.notes where agency_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb') <> 0
    or (select count(*) from public.jobs where agency_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb') <> 0
  then
    raise exception 'FAIL: Recruiter A leaked Agency B rows!';
  end if;

  if (select count(*) from public.candidates where agency_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') <> 1 then
    raise exception 'FAIL: Recruiter A could not read own Agency A candidate!';
  end if;

  update public.candidates
  set full_name = 'Tampered'
  where id = 'bbbbbbbb-0000-0000-0000-000000000030';
  get diagnostics v_updated = row_count;
  if v_updated <> 0 then
    raise exception 'FAIL: Recruiter A updated Agency B candidate!';
  end if;

  begin
    perform public.move_application_stage('bbbbbbbb-0000-0000-0000-000000000040', 'screened', 1, 'cross-tenant');
  exception
    when raise_exception then
      v_blocked := true;
  end;

  if not v_blocked then
    raise exception 'FAIL: Recruiter A moved Agency B application!';
  end if;

  -- Migration 0010: cross-tenant FK insert/update checks for interviews & deletion_requests
  v_blocked := false;
  begin
    insert into public.interviews (agency_id, application_id, scheduled_at, mode)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-0000-0000-0000-000000000040', now() + interval '1 day', 'video');
  exception
    when insufficient_privilege then
      v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'FAIL: Recruiter A inserted interview referencing Agency B application!';
  end if;

  insert into public.interviews (agency_id, application_id, scheduled_at, mode)
  values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaaaaaa-0000-0000-0000-000000000040', now() + interval '1 day', 'video');

  v_blocked := false;
  begin
    update public.interviews
    set application_id = 'bbbbbbbb-0000-0000-0000-000000000040'
    where application_id = 'aaaaaaaa-0000-0000-0000-000000000040';
  exception
    when insufficient_privilege then
      v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'FAIL: Recruiter A updated interview to point at Agency B application!';
  end if;

  v_blocked := false;
  begin
    insert into public.deletion_requests (agency_id, candidate_id, reason)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-0000-0000-0000-000000000030', 'cross-tenant');
  exception
    when insufficient_privilege then
      v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'FAIL: Recruiter A inserted deletion_request referencing Agency B candidate!';
  end if;

  insert into public.deletion_requests (agency_id, candidate_id, reason)
  values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaaaaaa-0000-0000-0000-000000000030', 'valid');

  raise notice 'PASS: Recruiter A strictly isolated from Agency B (incl. 0010 FK checks)';
end $$;

-- 7. Candidate A MUST see ONLY own profile/application/consent (0 Candidate B rows, 0 private notes)
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111102","role":"authenticated"}', true);
do $$
declare
  v_blocked boolean := false;
begin
  if (select count(*) from public.candidates) <> 1
    or (select id from public.candidates limit 1) <> 'aaaaaaaa-0000-0000-0000-000000000030'
  then
    raise exception 'FAIL: Candidate A did not see strictly own candidate row!';
  end if;

  if (select count(*) from public.applications) <> 1
    or (select count(*) from public.consent_records) <> 1
  then
    raise exception 'FAIL: Candidate A application/consent scoping broken!';
  end if;

  if (select count(*) from public.notes) <> 0
    or (select count(*) from public.stage_history) <> 0
    or (select count(*) from public.shortlists) <> 0
    or (select count(*) from public.notifications) <> 0
    or (select count(*) from public.outbox_events) <> 0
    or (select count(*) from public.audit_logs) <> 0
  then
    raise exception 'FAIL: Candidate A accessed internal recruiter tables!';
  end if;

  -- Candidate cannot forge another agency_id on deletion_requests
  begin
    insert into public.deletion_requests (agency_id, candidate_id, reason)
    values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'aaaaaaaa-0000-0000-0000-000000000030', 'forged-agency');
  exception
    when insufficient_privilege then
      v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'FAIL: Candidate A forged Agency B agency_id on deletion_requests!';
  end if;

  insert into public.deletion_requests (agency_id, candidate_id, reason)
  values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaaaaaa-0000-0000-0000-000000000030', 'valid-self');

  -- Candidate cannot insert into recruiter-owned outbox_events
  v_blocked := false;
  begin
    insert into public.outbox_events (agency_id, event_type, aggregate_type, aggregate_id)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'resume.uploaded', 'candidate', 'aaaaaaaa-0000-0000-0000-000000000030');
  exception
    when insufficient_privilege then
      v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'FAIL: Candidate A inserted into outbox_events!';
  end if;

  raise notice 'PASS: Candidate A strictly isolated to own records (incl. 0010 & outbox checks)';
end $$;

reset role;

-- 8. Verify append-only trigger blocks DELETE on consent_records
do $$
declare
  v_blocked boolean := false;
begin
  begin
    delete from public.consent_records where id = 'aaaaaaaa-0000-0000-0000-000000000060';
  exception
    when raise_exception then
      v_blocked := true;
  end;

  if not v_blocked then
    raise exception 'FAIL: consent_records allowed DELETE!';
  end if;
  raise notice 'PASS: append-only trigger blocked DELETE on consent_records';
end $$;

rollback;
