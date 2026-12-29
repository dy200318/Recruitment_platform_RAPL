-- =============================================================================
-- Right Advisors — Stage B Migration 0004: Phase 3 Marketplace Tables & FTS
--
-- Additive, backward-compatible migration implementing Blueprint pp. 06, 10–12:
--   - applications.resume_id (immutable resume snapshot reference)
--   - public.interviews (scheduling UI + POST /api/v1/interviews)
--   - public.outbox_events (transactional async event outbox)
--   - public.audit_logs (append-only sensitive access & permission log)
--   - public.deletion_requests (privacy / erasure request queue)
--   - GIN full-text & array indexes on candidates/jobs (no OpenSearch needed yet)
--   - public.list_open_jobs RPC (safe public job discovery projection)
--
-- Every table enables RLS with a single explicit policy per role/action and
-- `(select ...)` initPlan caching to prevent advisor warnings.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Optional Immutable Resume Snapshot Reference on Applications
-- -----------------------------------------------------------------------------
alter table public.applications
  add column if not exists resume_id uuid references public.parsed_resumes(id) on delete set null;

create index if not exists idx_applications_resume_id
  on public.applications (resume_id);

-- -----------------------------------------------------------------------------
-- 2. Interviews
-- -----------------------------------------------------------------------------
create table if not exists public.interviews (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  scheduled_at timestamptz not null,
  duration_minutes integer not null default 45 check (duration_minutes between 15 and 240),
  mode text not null default 'video' check (mode in ('video', 'phone', 'onsite')),
  meeting_url text not null default '',
  interviewer_name text not null default '',
  status text not null default 'scheduled' check (status in ('scheduled', 'completed', 'cancelled')),
  created_by uuid references public.recruiters(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_interviews_agency_id on public.interviews (agency_id);
create index if not exists idx_interviews_application_id on public.interviews (application_id);
create index if not exists idx_interviews_created_by on public.interviews (created_by);
create index if not exists idx_interviews_scheduled_at on public.interviews (agency_id, scheduled_at);

drop trigger if exists trg_interviews_updated_at on public.interviews;
create trigger trg_interviews_updated_at
  before update on public.interviews
  for each row execute function public.set_updated_at();

alter table public.interviews enable row level security;

create policy "interviews_select"
  on public.interviews for select
  to authenticated
  using (
    agency_id = (select public.current_agency_id())
    or exists (
      select 1
      from public.applications a
      join public.candidates c on c.id = a.candidate_id
      where a.id = application_id
        and c.auth_user_id = (select auth.uid())
    )
  );

create policy "interviews_recruiter_insert"
  on public.interviews for insert
  to authenticated
  with check (agency_id = (select public.current_agency_id()));

create policy "interviews_recruiter_update"
  on public.interviews for update
  to authenticated
  using (agency_id = (select public.current_agency_id()))
  with check (agency_id = (select public.current_agency_id()));

create policy "interviews_recruiter_delete"
  on public.interviews for delete
  to authenticated
  using (agency_id = (select public.current_agency_id()));

grant select, insert, update, delete on public.interviews to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Transactional Outbox Events (Async Parsing, Email, Search Sync)
-- -----------------------------------------------------------------------------
create table if not exists public.outbox_events (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  event_type text not null check (length(trim(event_type)) > 0),
  aggregate_type text not null check (length(trim(aggregate_type)) > 0),
  aggregate_id text not null,
  idempotency_key text unique,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'processing', 'completed', 'dead_letter')),
  attempts integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 5 check (max_attempts >= 1),
  last_error text,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);

create index if not exists idx_outbox_events_agency_id on public.outbox_events (agency_id);
create index if not exists idx_outbox_events_pending
  on public.outbox_events (created_at)
  where status = 'pending';

alter table public.outbox_events enable row level security;

create policy "outbox_events_recruiter_select"
  on public.outbox_events for select
  to authenticated
  using (agency_id = (select public.current_agency_id()));

create policy "outbox_events_recruiter_insert"
  on public.outbox_events for insert
  to authenticated
  with check (agency_id = (select public.current_agency_id()));

create policy "outbox_events_recruiter_update"
  on public.outbox_events for update
  to authenticated
  using (agency_id = (select public.current_agency_id()))
  with check (agency_id = (select public.current_agency_id()));

create policy "outbox_events_recruiter_delete"
  on public.outbox_events for delete
  to authenticated
  using (agency_id = (select public.current_agency_id()));

grant select, insert, update, delete on public.outbox_events to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Append-Only Audit Logs (Sensitive Access, Exports, Permission Changes)
-- -----------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  actor_name text not null,
  action text not null check (length(trim(action)) > 0),
  resource_type text not null check (length(trim(resource_type)) > 0),
  resource_id text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_agency_created
  on public.audit_logs (agency_id, created_at desc);
create index if not exists idx_audit_logs_actor_user_id
  on public.audit_logs (actor_user_id);

drop trigger if exists trg_audit_logs_append_only on public.audit_logs;
create trigger trg_audit_logs_append_only
  before update or delete on public.audit_logs
  for each row execute function public.prevent_mutation();

alter table public.audit_logs enable row level security;

create policy "audit_logs_recruiter_select"
  on public.audit_logs for select
  to authenticated
  using (agency_id = (select public.current_agency_id()));

create policy "audit_logs_recruiter_insert"
  on public.audit_logs for insert
  to authenticated
  with check (agency_id = (select public.current_agency_id()));

grant select, insert on public.audit_logs to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Privacy / Deletion Requests
-- -----------------------------------------------------------------------------
create table if not exists public.deletion_requests (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  candidate_id uuid not null references public.candidates(id) on delete cascade,
  requested_by uuid references auth.users(id) on delete set null,
  reason text not null default '',
  status text not null default 'pending' check (status in ('pending', 'in_review', 'completed', 'rejected')),
  requested_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by text
);

create index if not exists idx_deletion_requests_agency_id on public.deletion_requests (agency_id);
create index if not exists idx_deletion_requests_candidate_id on public.deletion_requests (candidate_id);
create index if not exists idx_deletion_requests_requested_by on public.deletion_requests (requested_by);

alter table public.deletion_requests enable row level security;

create policy "deletion_requests_select"
  on public.deletion_requests for select
  to authenticated
  using (
    agency_id = (select public.current_agency_id())
    or exists (
      select 1 from public.candidates c
      where c.id = candidate_id
        and c.auth_user_id = (select auth.uid())
    )
  );

create policy "deletion_requests_insert"
  on public.deletion_requests for insert
  to authenticated
  with check (
    agency_id = (select public.current_agency_id())
    or exists (
      select 1 from public.candidates c
      where c.id = candidate_id
        and c.auth_user_id = (select auth.uid())
    )
  );

create policy "deletion_requests_recruiter_update"
  on public.deletion_requests for update
  to authenticated
  using (agency_id = (select public.current_agency_id()))
  with check (agency_id = (select public.current_agency_id()));

create policy "deletion_requests_recruiter_delete"
  on public.deletion_requests for delete
  to authenticated
  using (agency_id = (select public.current_agency_id()));

grant select, insert, update, delete on public.deletion_requests to authenticated;

-- -----------------------------------------------------------------------------
-- 6. Postgres Full-Text & Skill Indexes (Scale Before OpenSearch)
-- -----------------------------------------------------------------------------
create index if not exists idx_candidates_fts
  on public.candidates
  using gin (to_tsvector('english', coalesce(full_name, '') || ' ' || coalesce(current_title, '') || ' ' || coalesce(city, '')));

create index if not exists idx_candidates_skills_gin
  on public.candidates using gin (skills);

create index if not exists idx_jobs_fts
  on public.jobs
  using gin (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(category, '') || ' ' || coalesce(location, '') || ' ' || coalesce(summary, '')));

-- -----------------------------------------------------------------------------
-- 7. Public Job Discovery RPC (Non-Sensitive Open Role Fields Only)
-- -----------------------------------------------------------------------------
create or replace function public.list_open_jobs(
  p_query text default null,
  p_location text default null,
  p_category text default null,
  p_limit integer default 25
)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(row_json order by created_at desc), '[]'::jsonb)
  from (
    select
      j.created_at,
      jsonb_build_object(
        'id', j.slug,
        'title', j.title,
        'category', j.category,
        'location', j.location,
        'openings', j.openings,
        'compensation', j.compensation,
        'summary', j.summary,
        'clientName', cl.name,
        'createdAt', j.created_at
      ) as row_json
    from public.jobs j
    join public.clients cl on cl.id = j.client_id
    where j.status = 'open'
      and (
        nullif(trim(p_query), '') is null
        or j.title ilike '%' || trim(p_query) || '%'
        or j.summary ilike '%' || trim(p_query) || '%'
        or j.category ilike '%' || trim(p_query) || '%'
        or cl.name ilike '%' || trim(p_query) || '%'
      )
      and (
        nullif(trim(p_location), '') is null
        or j.location ilike '%' || trim(p_location) || '%'
      )
      and (
        nullif(trim(p_category), '') is null
        or j.category ilike '%' || trim(p_category) || '%'
      )
    order by j.created_at desc
    limit least(greatest(coalesce(p_limit, 25), 1), 100)
  ) sub;
$$;

revoke all on function public.list_open_jobs(text, text, text, integer) from public;
grant execute on function public.list_open_jobs(text, text, text, integer) to anon, authenticated;
