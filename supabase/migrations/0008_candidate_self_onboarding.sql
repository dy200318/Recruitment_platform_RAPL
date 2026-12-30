-- =============================================================================
-- Right Advisors — Stage B Migration 0008: Candidate Self-Onboarding & Apply RPCs
--
-- Enables standalone candidate sign-up / login via Supabase Auth while keeping
-- strict RLS & least-privilege table grants intact:
--   1. `public.ensure_candidate_profile(...)` creates (or claims by confirmed
--      email) a `candidates` row linked to `auth.uid()` in the default agency,
--      and appends a `consent_records` row when consent_version is supplied.
--   2. `public.apply_to_open_job(p_job_slug, p_resume_id)` lets an authenticated
--      candidate apply strictly as themselves to an open, non-filled job.
-- =============================================================================

create or replace function public.ensure_candidate_profile(
  p_full_name text default null,
  p_consent_version text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
  v_confirmed_at timestamptz;
  v_agency_id uuid;
  v_cand public.candidates;
  v_safe_name text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select lower(trim(u.email)), u.email_confirmed_at
  into v_email, v_confirmed_at
  from auth.users u
  where u.id = v_uid;

  if v_email is null or v_email = '' then
    raise exception 'Authenticated user email is required';
  end if;

  -- 1. Already linked to this auth user
  select * into v_cand
  from public.candidates
  where auth_user_id = v_uid
  limit 1;

  -- 2. Claim an unlinked recruiter-created row only when email is confirmed
  if v_cand.id is null and v_confirmed_at is not null then
    select * into v_cand
    from public.candidates
    where lower(email) = v_email
      and auth_user_id is null
    order by created_at asc
    limit 1
    for update;

    if v_cand.id is not null then
      update public.candidates
      set auth_user_id = v_uid,
          updated_at = now()
      where id = v_cand.id
      returning * into v_cand;
    end if;
  end if;

  -- 3. Create brand-new candidate row inside default agency
  if v_cand.id is null then
    select id into v_agency_id
    from public.agencies
    order by created_at asc
    limit 1;

    if v_agency_id is null then
      raise exception 'No default agency configured';
    end if;

    v_safe_name := nullif(trim(coalesce(p_full_name, '')), '');
    if v_safe_name is null then
      v_safe_name := initcap(regexp_replace(split_part(v_email, '@', 1), '[._-]+', ' ', 'g'));
    end if;

    insert into public.candidates (agency_id, auth_user_id, full_name, email)
    values (v_agency_id, v_uid, v_safe_name, v_email)
    returning * into v_cand;
  end if;

  -- 4. Record versioned consent if provided (append-only, deduplicated per version)
  if nullif(trim(coalesce(p_consent_version, '')), '') is not null then
    if not exists (
      select 1
      from public.consent_records
      where candidate_id = v_cand.id
        and consent_version = trim(p_consent_version)
    ) then
      insert into public.consent_records (
        agency_id,
        candidate_id,
        consent_version,
        purpose,
        source
      )
      values (
        v_cand.agency_id,
        v_cand.id,
        trim(p_consent_version),
        'Profile storage and recruitment matching',
        'candidate_portal'
      );
    end if;
  end if;

  return jsonb_build_object(
    'id', v_cand.id,
    'agencyId', v_cand.agency_id,
    'fullName', v_cand.full_name,
    'email', v_cand.email,
    'city', v_cand.city,
    'currentRole', v_cand.current_title,
    'expMonths', v_cand.exp_months,
    'noticeDays', v_cand.notice_days,
    'expectedCtc', v_cand.expected_ctc,
    'skills', v_cand.skills
  );
end;
$$;

revoke all on function public.ensure_candidate_profile(text, text) from public, anon;
grant execute on function public.ensure_candidate_profile(text, text) to authenticated;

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

  return jsonb_build_object(
    'id', v_app.id,
    'jobSlug', v_job.slug,
    'stage', v_app.stage
  );
end;
$$;

revoke all on function public.apply_to_open_job(text, uuid) from public, anon;
grant execute on function public.apply_to_open_job(text, uuid) to authenticated;
