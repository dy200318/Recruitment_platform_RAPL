-- =============================================================================
-- Right Advisors — Stage B RLS Isolation Verification Checklist
-- Run in Supabase SQL Editor AFTER applying 0001_init.sql and seed.sql.
-- Wrap checks inside BEGIN ... ROLLBACK so zero test rows persist.
-- =============================================================================

begin;

-- 1. Confirm RLS is enabled on EVERY domain table
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
  and tablename in (
    'pipeline_stages', 'agencies', 'recruiters', 'clients', 'jobs',
    'candidates', 'parsed_resumes', 'consent_records', 'applications',
    'stage_history', 'notes', 'shortlists', 'shortlist_items', 'notifications'
  )
order by tablename;
-- EXPECTED: rowsecurity = true on all 14 rows.

-- 2. Confirm private `resumes` bucket is NOT public and enforces 5 MB PDF/DOCX
select id, public, file_size_limit, allowed_mime_types
from storage.buckets
where id = 'resumes';
-- EXPECTED: public = false, file_size_limit = 5242880.

-- 3. Anonymous role MUST see zero rows from private recruiter/candidate tables
set local role anon;
select count(*) as anon_candidates from public.candidates;      -- EXPECTED: 0
select count(*) as anon_notes from public.notes;                -- EXPECTED: 0
select count(*) as anon_applications from public.applications;  -- EXPECTED: 0
select count(*) as anon_notifications from public.notifications;-- EXPECTED: 0
select count(*) as anon_shortlists from public.shortlists;      -- EXPECTED: 0
select count(*) as anon_stages from public.pipeline_stages;     -- EXPECTED: 9 (public metadata)

-- 4. Verify anonymous role CANNOT execute move_application_stage
do $$
begin
  perform public.move_application_stage(gen_random_uuid(), 'screened', 1, 'should fail');
  raise exception 'FAIL: anon executed move_application_stage!';
exception
  when insufficient_privilege then
    raise notice 'PASS: anon blocked from move_application_stage';
end $$;

reset role;

-- 5. Confirm append-only trigger blocks updates/deletes on stage_history & consent_records
select tgname, tgrelid::regclass as table_name
from pg_trigger
where tgname in ('trg_stage_history_append_only', 'trg_consent_records_append_only');
-- EXPECTED: 2 rows.

rollback;
