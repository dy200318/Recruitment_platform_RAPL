-- =============================================================================
-- Right Advisors — Recruitment Platform (Stage B Initial Schema & RLS)
-- Migration: 0001_init.sql
--
-- Design highlights:
-- - Pipeline stages live in `pipeline_stages` (TEXT keys, NOT rigid Postgres ENUM)
--   so stages such as language_test, documents, or visa can be added/reordered later
--   with a tiny INSERT/UPDATE migration.
-- - Multi-tenant ready via `agency_id` on core tables.
-- - Append-only audit trails on `stage_history` and `consent_records`.
-- - Optimistic locking (`applications.version`) prevents concurrent overwrite.
-- - Client shortlists expose permitted fields ONLY via SECURITY DEFINER RPCs.
-- - Private `resumes` Storage bucket (signed URLs only; PDF/DOCX <= 5 MB).
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. Helper Functions
-- -----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.prevent_mutation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'Table % is append-only and cannot be modified or deleted', tg_table_name;
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. Flexible Pipeline Stage Metadata (Alterable Later Without ENUM Migration)
-- -----------------------------------------------------------------------------

create table if not exists public.pipeline_stages (
  id text primary key,
  label text not null,
  short_label text not null,
  sort_order integer not null,
  is_active_stage boolean not null default true,
  is_terminal boolean not null default false,
  shortlist_eligible boolean not null default false,
  allowed_next text[] not null default '{}',
  description text not null default ''
);

insert into public.pipeline_stages
  (id, label, short_label, sort_order, is_active_stage, is_terminal, shortlist_eligible, allowed_next, description)
values
  ('sourced',            'Sourced',            'Sourced',     10, true,  false, false, array['screened','rejected','withdrawn'], 'Profile added or imported; screening pending'),
  ('screened',           'Screened',           'Screened',    20, true,  false, true,  array['sourced','submitted','rejected','withdrawn'], 'Recruiter checked eligibility, CTC, and notice period'),
  ('submitted',          'Submitted',          'Submitted',   30, true,  false, true,  array['screened','client_shortlisted','rejected','withdrawn'], 'Shared with client for review'),
  ('client_shortlisted', 'Client shortlisted', 'Shortlisted', 40, true,  false, false, array['submitted','interview','rejected','withdrawn'], 'Approved by client or on an active shortlist link'),
  ('interview',          'Interview',          'Interview',   50, true,  false, false, array['client_shortlisted','offer','rejected','withdrawn'], 'Interview round scheduled or in progress'),
  ('offer',              'Offer',              'Offer',       60, true,  false, false, array['joined','rejected','withdrawn'], 'Offer rolled out; awaiting acceptance/joining'),
  ('joined',             'Joined',             'Joined',      70, false, true,  false, array[]::text[], 'Candidate successfully joined (final)'),
  ('rejected',           'Rejected',           'Rejected',    80, false, true,  false, array['sourced','screened'], 'Not selected by recruiter or client'),
  ('withdrawn',          'Withdrawn',          'Withdrawn',   90, false, true,  false, array['sourced','screened'], 'Candidate opted out of the process')
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- 3. Agencies & Profiles (Recruiters / Admins / Candidates)
-- -----------------------------------------------------------------------------

create table if not exists public.agencies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  created_at timestamptz not null default now()
);

create table if not exists public.recruiters (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  auth_user_id uuid unique references auth.users(id) on delete set null,
  full_name text not null,
  email text not null unique,
  role text not null check (role in ('admin', 'lead', 'recruiter')),
  initials text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_recruiters_updated_at
  before update on public.recruiters
  for each row execute function public.set_updated_at();

-- Helper: current authenticated user's recruiter row (null for candidates/anon)
create or replace function public.current_recruiter()
returns public.recruiters
language sql
stable
security definer
set search_path = public
as $$
  select r.*
  from public.recruiters r
  where r.auth_user_id = (select auth.uid())
    and r.active = true
  limit 1;
$$;

create or replace function public.current_agency_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select r.agency_id
  from public.recruiters r
  where r.auth_user_id = (select auth.uid())
    and r.active = true
  limit 1;
$$;

revoke all on function public.current_recruiter() from public, anon;
grant execute on function public.current_recruiter() to authenticated;

revoke all on function public.current_agency_id() from public, anon;
grant execute on function public.current_agency_id() to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Clients & Jobs
-- -----------------------------------------------------------------------------

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  name text not null,
  country text not null,
  sector text not null,
  contact_name text not null,
  contact_email text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_clients_updated_at
  before update on public.clients
  for each row execute function public.set_updated_at();

create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete restrict,
  assigned_recruiter_id uuid references public.recruiters(id) on delete set null,
  slug text not null unique,
  title text not null,
  category text not null,
  location text not null,
  openings integer not null check (openings > 0),
  status text not null default 'open' check (status in ('open', 'on_hold', 'closed')),
  summary text not null default '',
  compensation text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_jobs_agency_status on public.jobs (agency_id, status);
create trigger trg_jobs_updated_at
  before update on public.jobs
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. Candidates, Parsed Resumes & Versioned Consent Records
-- -----------------------------------------------------------------------------

create table if not exists public.candidates (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  auth_user_id uuid unique references auth.users(id) on delete set null,
  full_name text not null,
  email text not null,
  phone text not null default '',
  city text not null default '',
  current_title text not null default '',
  exp_months integer not null default 0 check (exp_months >= 0),
  notice_days integer not null default 0 check (notice_days >= 0),
  expected_ctc text not null default '',
  skills text[] not null default '{}',
  languages text[] not null default '{}',
  certifications text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (agency_id, email)
);

create index if not exists idx_candidates_agency on public.candidates (agency_id);
create trigger trg_candidates_updated_at
  before update on public.candidates
  for each row execute function public.set_updated_at();

create table if not exists public.parsed_resumes (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  candidate_id uuid not null references public.candidates(id) on delete cascade,
  storage_path text not null,
  file_name text not null,
  mime_type text not null check (mime_type in (
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  )),
  file_size_bytes integer not null check (file_size_bytes > 0 and file_size_bytes <= 5242880),
  parse_status text not null default 'uploaded' check (parse_status in ('uploaded', 'parsed', 'failed')),
  summary text not null default '',
  skills text[] not null default '{}',
  experience jsonb not null default '[]'::jsonb,
  education jsonb not null default '[]'::jsonb,
  languages text[] not null default '{}',
  certifications text[] not null default '{}',
  confirmed boolean not null default false,
  confirmed_by text,
  confirmed_at timestamptz,
  uploaded_at timestamptz not null default now()
);

create index if not exists idx_parsed_resumes_candidate on public.parsed_resumes (candidate_id, uploaded_at desc);

create table if not exists public.consent_records (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  candidate_id uuid not null references public.candidates(id) on delete cascade,
  consent_version text not null,
  purpose text not null default 'Profile storage and recruitment matching',
  source text not null default 'candidate_portal',
  granted_at timestamptz not null default now(),
  ip_hash text,
  user_agent text
);

create index if not exists idx_consent_records_candidate on public.consent_records (candidate_id, granted_at desc);
create trigger trg_consent_records_append_only
  before update or delete on public.consent_records
  for each row execute function public.prevent_mutation();

-- -----------------------------------------------------------------------------
-- 6. Applications, Append-Only Stage History & Private Notes
-- -----------------------------------------------------------------------------

create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  candidate_id uuid not null references public.candidates(id) on delete cascade,
  stage text not null references public.pipeline_stages(id),
  stage_entered_at timestamptz not null default now(),
  version integer not null default 1 check (version >= 1),
  interview_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (job_id, candidate_id)
);

create index if not exists idx_applications_job_stage on public.applications (job_id, stage);
create index if not exists idx_applications_candidate on public.applications (candidate_id);
create trigger trg_applications_updated_at
  before update on public.applications
  for each row execute function public.set_updated_at();

create table if not exists public.stage_history (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  from_stage text references public.pipeline_stages(id),
  to_stage text not null references public.pipeline_stages(id),
  changed_by text not null,
  note text,
  at timestamptz not null default now()
);

create index if not exists idx_stage_history_app on public.stage_history (application_id, at desc);
create trigger trg_stage_history_append_only
  before update or delete on public.stage_history
  for each row execute function public.prevent_mutation();

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  author_id uuid references public.recruiters(id) on delete set null,
  author_name text not null,
  body text not null check (length(trim(body)) > 0),
  at timestamptz not null default now()
);

create index if not exists idx_notes_app on public.notes (application_id, at desc);

-- -----------------------------------------------------------------------------
-- 7. Client Shortlists & Recruiter Notifications
-- -----------------------------------------------------------------------------

create table if not exists public.shortlists (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  token text not null unique,
  created_by uuid references public.recruiters(id) on delete set null,
  created_by_name text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days')
);

create index if not exists idx_shortlists_token on public.shortlists (token);

create table if not exists public.shortlist_items (
  id uuid primary key default gen_random_uuid(),
  shortlist_id uuid not null references public.shortlists(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  decision text not null default 'pending' check (decision in ('pending', 'accepted', 'rejected')),
  comment text not null default '',
  decided_at timestamptz,
  unique (shortlist_id, application_id)
);

create index if not exists idx_shortlist_items_shortlist on public.shortlist_items (shortlist_id);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  recipient_recruiter_id uuid references public.recruiters(id) on delete cascade,
  kind text not null check (kind in ('client_decision', 'candidate_update')),
  title text not null,
  description text not null,
  href text not null,
  decisions jsonb not null default '[]'::jsonb,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_agency_unread
  on public.notifications (agency_id, read, created_at desc);

-- -----------------------------------------------------------------------------
-- 8. Row-Level Security (RLS)
-- -----------------------------------------------------------------------------

alter table public.pipeline_stages enable row level security;
alter table public.agencies enable row level security;
alter table public.recruiters enable row level security;
alter table public.clients enable row level security;
alter table public.jobs enable row level security;
alter table public.candidates enable row level security;
alter table public.parsed_resumes enable row level security;
alter table public.consent_records enable row level security;
alter table public.applications enable row level security;
alter table public.stage_history enable row level security;
alter table public.notes enable row level security;
alter table public.shortlists enable row level security;
alter table public.shortlist_items enable row level security;
alter table public.notifications enable row level security;

-- Public read on stage metadata (no personal data)
create policy "pipeline_stages_read_all"
  on public.pipeline_stages for select
  to anon, authenticated
  using (true);

-- Agencies & recruiters (same-agency recruiters only)
create policy "agencies_recruiter_read"
  on public.agencies for select
  to authenticated
  using (id = (select public.current_agency_id()));

create policy "recruiters_same_agency_read"
  on public.recruiters for select
  to authenticated
  using (agency_id = (select public.current_agency_id()));

-- Clients & jobs (recruiter-only direct table access)
create policy "clients_same_agency_all"
  on public.clients for all
  to authenticated
  using (agency_id = (select public.current_agency_id()))
  with check (agency_id = (select public.current_agency_id()));

create policy "jobs_same_agency_all"
  on public.jobs for all
  to authenticated
  using (agency_id = (select public.current_agency_id()))
  with check (agency_id = (select public.current_agency_id()));

-- Candidates: recruiters manage same-agency; candidate reads/updates only self
create policy "candidates_recruiter_all"
  on public.candidates for all
  to authenticated
  using (agency_id = (select public.current_agency_id()))
  with check (agency_id = (select public.current_agency_id()));

create policy "candidates_self_read"
  on public.candidates for select
  to authenticated
  using (auth_user_id = (select auth.uid()));

create policy "candidates_self_update"
  on public.candidates for update
  to authenticated
  using (auth_user_id = (select auth.uid()))
  with check (auth_user_id = (select auth.uid()));

-- Parsed resumes: recruiters + owning candidate only
create policy "parsed_resumes_recruiter_all"
  on public.parsed_resumes for all
  to authenticated
  using (agency_id = (select public.current_agency_id()))
  with check (agency_id = (select public.current_agency_id()));

create policy "parsed_resumes_self_read"
  on public.parsed_resumes for select
  to authenticated
  using (
    exists (
      select 1 from public.candidates c
      where c.id = candidate_id and c.auth_user_id = (select auth.uid())
    )
  );

create policy "parsed_resumes_self_insert"
  on public.parsed_resumes for insert
  to authenticated
  with check (
    exists (
      select 1 from public.candidates c
      where c.id = candidate_id and c.auth_user_id = (select auth.uid())
    )
  );

-- Consent records: append-only; recruiters read same agency; candidate inserts/reads own
create policy "consent_recruiter_read"
  on public.consent_records for select
  to authenticated
  using (agency_id = (select public.current_agency_id()));

create policy "consent_self_read"
  on public.consent_records for select
  to authenticated
  using (
    exists (
      select 1 from public.candidates c
      where c.id = candidate_id and c.auth_user_id = (select auth.uid())
    )
  );

create policy "consent_self_insert"
  on public.consent_records for insert
  to authenticated
  with check (
    exists (
      select 1 from public.candidates c
      where c.id = candidate_id and c.auth_user_id = (select auth.uid())
    )
  );

-- Applications: recruiters full agency access; candidate read-only own applications
create policy "applications_recruiter_all"
  on public.applications for all
  to authenticated
  using (agency_id = (select public.current_agency_id()))
  with check (agency_id = (select public.current_agency_id()));

create policy "applications_self_read"
  on public.applications for select
  to authenticated
  using (
    exists (
      select 1 from public.candidates c
      where c.id = candidate_id and c.auth_user_id = (select auth.uid())
    )
  );

-- Stage history & private notes: recruiter-only (never exposed to candidates or clients)
create policy "stage_history_recruiter_read"
  on public.stage_history for select
  to authenticated
  using (agency_id = (select public.current_agency_id()));

create policy "stage_history_recruiter_insert"
  on public.stage_history for insert
  to authenticated
  with check (agency_id = (select public.current_agency_id()));

create policy "notes_recruiter_all"
  on public.notes for all
  to authenticated
  using (agency_id = (select public.current_agency_id()))
  with check (agency_id = (select public.current_agency_id()));

-- Shortlists: direct table access is recruiter-only (clients MUST go through RPCs)
create policy "shortlists_recruiter_all"
  on public.shortlists for all
  to authenticated
  using (agency_id = (select public.current_agency_id()))
  with check (agency_id = (select public.current_agency_id()));

create policy "shortlist_items_recruiter_all"
  on public.shortlist_items for all
  to authenticated
  using (
    exists (
      select 1 from public.shortlists s
      where s.id = shortlist_id and s.agency_id = (select public.current_agency_id())
    )
  )
  with check (
    exists (
      select 1 from public.shortlists s
      where s.id = shortlist_id and s.agency_id = (select public.current_agency_id())
    )
  );

-- Notifications: recruiter-only
create policy "notifications_recruiter_all"
  on public.notifications for all
  to authenticated
  using (agency_id = (select public.current_agency_id()))
  with check (agency_id = (select public.current_agency_id()));

-- -----------------------------------------------------------------------------
-- 9. Atomic RPCs: Stage Moves (Optimistic Lock) & Privacy-Filtered Shortlists
-- -----------------------------------------------------------------------------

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

  update public.applications
  set stage = p_to_stage,
      stage_entered_at = now(),
      version = version + 1
  where id = v_app.id
  returning * into v_updated;

  insert into public.stage_history (agency_id, application_id, from_stage, to_stage, changed_by, note)
  values (v_app.agency_id, v_app.id, v_app.stage, p_to_stage, v_rec.full_name, p_note);

  return v_updated;
end;
$$;

-- Client-facing read: strictly permitted fields ONLY (no phone, email, CTC, notes)
create or replace function public.get_public_shortlist(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_shortlist public.shortlists;
  v_result jsonb;
begin
  select * into v_shortlist
  from public.shortlists
  where token = p_token
    and expires_at > now()
  limit 1;

  if v_shortlist.id is null then
    return null;
  end if;

  select jsonb_build_object(
    'token', v_shortlist.token,
    'expiresAt', v_shortlist.expires_at,
    'job', jsonb_build_object(
      'title', j.title,
      'location', j.location,
      'category', j.category
    ),
    'client', jsonb_build_object(
      'name', cl.name,
      'contactName', cl.contact_name
    ),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'applicationId', si.application_id,
        'decision', si.decision,
        'comment', si.comment,
        'decidedAt', si.decided_at,
        'candidate', jsonb_build_object(
          'fullName', c.full_name,
          'currentRole', c.current_title,
          'expMonths', c.exp_months,
          'city', c.city,
          'noticeDays', c.notice_days,
          'skills', c.skills,
          'languages', c.languages,
          'certifications', c.certifications,
          'summary', coalesce(pr.summary, '')
        )
      ) order by c.full_name)
      from public.shortlist_items si
      join public.applications a on a.id = si.application_id
      join public.candidates c on c.id = a.candidate_id
      left join lateral (
        select summary
        from public.parsed_resumes pr2
        where pr2.candidate_id = c.id
        order by pr2.uploaded_at desc
        limit 1
      ) pr on true
      where si.shortlist_id = v_shortlist.id
    ), '[]'::jsonb)
  ) into v_result
  from public.jobs j
  join public.clients cl on cl.id = j.client_id
  where j.id = v_shortlist.job_id;

  return v_result;
end;
$$;

-- Client-facing write: atomically saves decisions, updates stages + history, and notifies recruiters
create or replace function public.submit_shortlist_decisions(
  p_token text,
  p_decisions jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shortlist public.shortlists;
  v_job public.jobs;
  v_client public.clients;
  v_entry jsonb;
  v_app_id uuid;
  v_decision text;
  v_comment text;
  v_app public.applications;
  v_target_stage text;
  v_candidate_name text;
  v_accepted integer := 0;
  v_rejected integer := 0;
  v_summary_items jsonb := '[]'::jsonb;
begin
  select * into v_shortlist
  from public.shortlists
  where token = p_token
    and expires_at > now()
  limit 1;

  if v_shortlist.id is null then
    raise exception 'Shortlist link is invalid or expired';
  end if;

  select * into v_job from public.jobs where id = v_shortlist.job_id;
  select * into v_client from public.clients where id = v_job.client_id;

  for v_entry in select * from jsonb_array_elements(coalesce(p_decisions, '[]'::jsonb))
  loop
    v_app_id := (v_entry ->> 'applicationId')::uuid;
    v_decision := v_entry ->> 'decision';
    v_comment := coalesce(trim(v_entry ->> 'comment'), '');

    if v_decision not in ('accepted', 'rejected') then
      continue;
    end if;

    update public.shortlist_items
    set decision = v_decision,
        comment = v_comment,
        decided_at = now()
    where shortlist_id = v_shortlist.id
      and application_id = v_app_id;

    if not found then
      continue;
    end if;

    select * into v_app
    from public.applications
    where id = v_app_id
    for update;

    select full_name into v_candidate_name
    from public.candidates
    where id = v_app.candidate_id;

    v_target_stage := case
      when v_decision = 'accepted' then 'client_shortlisted'
      else 'rejected'
    end;

    if v_app.stage <> v_target_stage and v_app.stage in ('submitted', 'client_shortlisted', 'rejected') then
      update public.applications
      set stage = v_target_stage,
          stage_entered_at = now(),
          version = version + 1
      where id = v_app.id;

      insert into public.stage_history (agency_id, application_id, from_stage, to_stage, changed_by, note)
      values (
        v_app.agency_id,
        v_app.id,
        v_app.stage,
        v_target_stage,
        v_client.contact_name,
        case when v_comment <> '' then 'Client feedback: ' || v_comment else 'Client ' || v_decision end
      );
    end if;

    if v_decision = 'accepted' then
      v_accepted := v_accepted + 1;
    else
      v_rejected := v_rejected + 1;
    end if;

    v_summary_items := v_summary_items || jsonb_build_array(jsonb_build_object(
      'candidateName', coalesce(v_candidate_name, 'Candidate'),
      'decision', v_decision,
      'comment', nullif(v_comment, '')
    ));
  end loop;

  if jsonb_array_length(v_summary_items) > 0 then
    insert into public.notifications (
      agency_id,
      recipient_recruiter_id,
      kind,
      title,
      description,
      href,
      decisions
    ) values (
      v_shortlist.agency_id,
      v_job.assigned_recruiter_id,
      'client_decision',
      v_client.contact_name || ' submitted shortlist feedback',
      v_job.title || ' • ' || v_accepted || ' accepted • ' || v_rejected || ' rejected',
      '/jobs/' || v_job.slug,
      v_summary_items
    );
  end if;

  return jsonb_build_object(
    'accepted', v_accepted,
    'rejected', v_rejected,
    'decisions', v_summary_items
  );
end;
$$;

-- Restrict RPC execute permissions explicitly
revoke all on function public.move_application_stage(uuid, text, integer, text) from public, anon;
grant execute on function public.move_application_stage(uuid, text, integer, text) to authenticated;

revoke all on function public.get_public_shortlist(text) from public;
grant execute on function public.get_public_shortlist(text) to anon, authenticated;

revoke all on function public.submit_shortlist_decisions(text, jsonb) from public;
grant execute on function public.submit_shortlist_decisions(text, jsonb) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 10. Private Storage Bucket for Resumes (PDF/DOCX <= 5 MB, signed URLs only)
-- -----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'resumes',
  'resumes',
  false,
  5242880,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do nothing;

create policy "resumes_recruiter_read"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = (select public.current_agency_id())::text
  );

create policy "resumes_recruiter_upload"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = (select public.current_agency_id())::text
  );

create policy "resumes_recruiter_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = (select public.current_agency_id())::text
  )
  with check (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = (select public.current_agency_id())::text
  );

create policy "resumes_candidate_self_read"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'resumes'
    and exists (
      select 1 from public.candidates c
      where c.auth_user_id = (select auth.uid())
        and (storage.foldername(name))[2] = c.id::text
    )
  );

create policy "resumes_candidate_self_upload"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'resumes'
    and exists (
      select 1 from public.candidates c
      where c.auth_user_id = (select auth.uid())
        and (storage.foldername(name))[2] = c.id::text
    )
  );

create policy "resumes_candidate_self_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'resumes'
    and exists (
      select 1 from public.candidates c
      where c.auth_user_id = (select auth.uid())
        and (storage.foldername(name))[2] = c.id::text
    )
  )
  with check (
    bucket_id = 'resumes'
    and exists (
      select 1 from public.candidates c
      where c.auth_user_id = (select auth.uid())
        and (storage.foldername(name))[2] = c.id::text
    )
  );

-- Explicit Data API grants (defense in depth when auto-expose is disabled)
grant select on public.pipeline_stages to anon, authenticated;
grant select on public.agencies, public.recruiters to authenticated;
grant select, insert, update, delete on
  public.clients, public.jobs, public.candidates, public.parsed_resumes,
  public.applications, public.notes, public.shortlists, public.shortlist_items,
  public.notifications
to authenticated;
grant select, insert on public.consent_records, public.stage_history to authenticated;
