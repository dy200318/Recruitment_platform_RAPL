-- =============================================================================
-- Right Advisors — Stage B Migration 0009: Candidate Notifications & Applied Jobs
--
-- Adds persistent bidirectional notifications + safe applied-jobs read RPC:
--   1. Adds `recipient_candidate_id` to `public.notifications` with single
--      per-action RLS policies so recruiters see agency notifications and
--      candidates see/mark-read strictly their own notifications.
--   2. Upgrades `public.apply_to_open_job` to create persistent notifications
--      naming the exact job for BOTH recruiter and candidate.
--   3. Upgrades `public.move_application_stage` to notify the candidate when
--      their application moves to a new stage.
--   4. Adds `public.list_my_applications()` so authenticated candidates can
--      track all applied jobs with safe public job metadata.
-- =============================================================================

alter table public.notifications
  add column if not exists recipient_candidate_id uuid references public.candidates(id) on delete cascade;

create index if not exists idx_notifications_candidate_unread
  on public.notifications (recipient_candidate_id, read, created_at desc)
  where recipient_candidate_id is not null;

-- Consolidate RLS: single explicit policy per action (no overlapping permissive policies)
drop policy if exists "notifications_recruiter_all" on public.notifications;
drop policy if exists "notifications_select" on public.notifications;
drop policy if exists "notifications_update" on public.notifications;
drop policy if exists "notifications_recruiter_insert" on public.notifications;
drop policy if exists "notifications_recruiter_delete" on public.notifications;

create policy "notifications_select"
  on public.notifications for select
  to authenticated
  using (
    (recipient_candidate_id is null and agency_id = (select public.current_agency_id()))
    or exists (
      select 1 from public.candidates c
      where c.id = recipient_candidate_id
        and c.auth_user_id = (select auth.uid())
    )
  );

create policy "notifications_update"
  on public.notifications for update
  to authenticated
  using (
    (recipient_candidate_id is null and agency_id = (select public.current_agency_id()))
    or exists (
      select 1 from public.candidates c
      where c.id = recipient_candidate_id
        and c.auth_user_id = (select auth.uid())
    )
  )
  with check (
    (recipient_candidate_id is null and agency_id = (select public.current_agency_id()))
    or exists (
      select 1 from public.candidates c
      where c.id = recipient_candidate_id
        and c.auth_user_id = (select auth.uid())
    )
  );

create policy "notifications_recruiter_insert"
  on public.notifications for insert
  to authenticated
  with check (agency_id = (select public.current_agency_id()));

create policy "notifications_recruiter_delete"
  on public.notifications for delete
  to authenticated
  using (
    recipient_candidate_id is null
    and agency_id = (select public.current_agency_id())
  );

-- Upgrade apply_to_open_job to persist recruiter + candidate notifications naming the job
create or replace function public.apply_to_open_job(
  p_job_slug text,
  p_resume_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_cand public.candidates;
  v_job public.jobs;
  v_client public.clients;
  v_joined integer;
  v_app public.applications;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select * into v_cand
  from public.candidates
  where auth_user_id = v_uid
  limit 1;

  if v_cand.id is null then
    raise exception 'Complete your candidate profile before applying';
  end if;

  select * into v_job
  from public.jobs
  where slug = trim(coalesce(p_job_slug, ''))
    and status = 'open'
  limit 1;

  if v_job.id is null then
    raise exception 'Open job not found or already closed';
  end if;

  select * into v_client
  from public.clients
  where id = v_job.client_id;

  select count(*)::integer into v_joined
  from public.applications
  where job_id = v_job.id
    and stage = 'joined';

  if v_joined >= v_job.openings then
    raise exception 'All openings for this job have already been filled';
  end if;

  if p_resume_id is not null and not exists (
    select 1 from public.parsed_resumes
    where id = p_resume_id
      and candidate_id = v_cand.id
  ) then
    raise exception 'Invalid resume reference';
  end if;

  insert into public.applications (
    agency_id,
    job_id,
    candidate_id,
    stage,
    resume_id
  )
  values (
    v_job.agency_id,
    v_job.id,
    v_cand.id,
    'sourced',
    p_resume_id
  )
  returning * into v_app;

  insert into public.stage_history (
    agency_id,
    application_id,
    from_stage,
    to_stage,
    changed_by,
    note
  )
  values (
    v_job.agency_id,
    v_app.id,
    null,
    'sourced',
    'Candidate (Portal)',
    'Applied via standalone candidate portal.'
  );

  -- Persistent recruiter notification naming candidate + job
  insert into public.notifications (
    agency_id,
    recipient_recruiter_id,
    recipient_candidate_id,
    kind,
    title,
    description,
    href
  )
  values (
    v_job.agency_id,
    v_job.assigned_recruiter_id,
    null,
    'candidate_update',
    'New application: ' || v_cand.full_name || ' applied to ' || v_job.title,
    coalesce(v_client.name, 'Hiring Partner') || ' • ' || v_job.location,
    '/jobs/' || v_job.slug
  );

  -- Persistent candidate notification confirming exact job applied to
  insert into public.notifications (
    agency_id,
    recipient_recruiter_id,
    recipient_candidate_id,
    kind,
    title,
    description,
    href
  )
  values (
    v_job.agency_id,
    null,
    v_cand.id,
    'candidate_update',
    'Applied to ' || v_job.title,
    coalesce(v_client.name, 'Hiring Partner') || ' • ' || v_job.location || ' — Track your progress under Applied Jobs.',
    '/jobs/?tab=applied'
  );

  return jsonb_build_object(
    'id', v_app.id,
    'jobSlug', v_job.slug,
    'jobTitle', v_job.title,
    'clientName', coalesce(v_client.name, 'Hiring Partner'),
    'location', v_job.location,
    'stage', v_app.stage
  );
end;
$$;

revoke all on function public.apply_to_open_job(text, uuid) from public, anon;
grant execute on function public.apply_to_open_job(text, uuid) to authenticated;

-- Upgrade move_application_stage to notify the candidate on every stage move
create or replace function public.move_application_stage(
  p_application_id uuid,
  p_to_stage text,
  p_expected_version integer,
  p_note text default null
)
returns public.applications
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rec public.recruiters;
  v_app public.applications;
  v_stage public.pipeline_stages;
  v_to_stage_meta public.pipeline_stages;
  v_job public.jobs;
  v_updated public.applications;
begin
  v_rec := public.current_recruiter();
  if v_rec.id is null then
    raise exception 'Unauthorized: recruiter account required';
  end if;

  select * into v_app
  from public.applications
  where id = p_application_id
    and agency_id = v_rec.agency_id
  for update;

  if v_app.id is null then
    raise exception 'Application not found';
  end if;

  if v_app.version <> p_expected_version then
    raise exception 'Conflict: application was updated by another session (expected v%, actual v%)',
      p_expected_version, v_app.version;
  end if;

  if v_app.stage = p_to_stage then
    return v_app;
  end if;

  select * into v_stage
  from public.pipeline_stages
  where id = v_app.stage;

  if not (p_to_stage = any(v_stage.allowed_next)) then
    raise exception 'Move blocked: cannot transition from % to %', v_app.stage, p_to_stage;
  end if;

  select * into v_to_stage_meta
  from public.pipeline_stages
  where id = p_to_stage;

  select * into v_job
  from public.jobs
  where id = v_app.job_id;

  update public.applications
  set stage = p_to_stage,
      stage_entered_at = now(),
      version = version + 1
  where id = v_app.id
  returning * into v_updated;

  insert into public.stage_history (agency_id, application_id, from_stage, to_stage, changed_by, note)
  values (v_app.agency_id, v_app.id, v_app.stage, p_to_stage, v_rec.full_name, p_note);

  if v_job.id is not null then
    insert into public.notifications (
      agency_id,
      recipient_recruiter_id,
      recipient_candidate_id,
      kind,
      title,
      description,
      href
    )
    values (
      v_app.agency_id,
      null,
      v_app.candidate_id,
      'candidate_update',
      'Status update: ' || v_job.title || ' → ' || coalesce(v_to_stage_meta.label, p_to_stage),
      'Your application moved to ' || coalesce(v_to_stage_meta.label, p_to_stage) || '. Open Applied Jobs to track progress.',
      '/jobs/?tab=applied'
    );
  end if;

  return v_updated;
end;
$$;

revoke all on function public.move_application_stage(uuid, text, integer, text) from public, anon;
grant execute on function public.move_application_stage(uuid, text, integer, text) to authenticated;

-- Candidate-safe read RPC: own applications joined with public job fields only
create or replace function public.list_my_applications()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', a.id,
        'jobSlug', j.slug,
        'jobTitle', j.title,
        'clientName', cl.name,
        'location', j.location,
        'category', j.category,
        'compensation', j.compensation,
        'jobStatus', j.status,
        'stage', a.stage,
        'stageEnteredAt', a.stage_entered_at,
        'interviewAt', a.interview_at
      )
      order by a.stage_entered_at desc
    ),
    '[]'::jsonb
  )
  from public.applications a
  join public.candidates c on c.id = a.candidate_id
  join public.jobs j on j.id = a.job_id
  join public.clients cl on cl.id = j.client_id
  where c.auth_user_id = (select auth.uid());
$$;

revoke all on function public.list_my_applications() from public, anon;
grant execute on function public.list_my_applications() to authenticated;
