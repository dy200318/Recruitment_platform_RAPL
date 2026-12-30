-- =============================================================================
-- Right Advisors — Stage B Migration 0006: Anti-Ghost-Job Auto-Close
--
-- Prevents filled mandates from lingering on the candidate portal:
--   1. Trigger on `public.applications` automatically sets `jobs.status = 'closed'`
--      as soon as `count(stage = 'joined') >= jobs.openings`.
--   2. Backfills any existing open job that is already completely filled.
--   3. Upgrades `public.list_open_jobs` to exclude filled jobs (defense in depth)
--      and include `remainingOpenings` + `joinedCount` on every card.
-- =============================================================================

create or replace function public.auto_close_filled_job()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_openings integer;
  v_status text;
  v_joined integer;
begin
  if new.stage <> 'joined' then
    return new;
  end if;

  select openings, status
  into v_openings, v_status
  from public.jobs
  where id = new.job_id
  for update;

  if v_status = 'open' then
    select count(*) into v_joined
    from public.applications
    where job_id = new.job_id
      and stage = 'joined';

    if v_joined >= v_openings then
      update public.jobs
      set status = 'closed',
          updated_at = now()
      where id = new.job_id
        and status = 'open';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_auto_close_filled_job on public.applications;
create trigger trg_auto_close_filled_job
  after insert or update of stage on public.applications
  for each row execute function public.auto_close_filled_job();

revoke all on function public.auto_close_filled_job() from public, anon, authenticated;

-- Close any already-filled open jobs immediately
update public.jobs j
set status = 'closed',
    updated_at = now()
where j.status = 'open'
  and (
    select count(*)
    from public.applications a
    where a.job_id = j.id
      and a.stage = 'joined'
  ) >= j.openings;

-- Defense-in-depth: exclude filled roles from public discovery & expose remainingOpenings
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
        'joinedCount', stats.joined_count,
        'remainingOpenings', greatest(j.openings - stats.joined_count, 0),
        'compensation', j.compensation,
        'summary', j.summary,
        'clientName', cl.name,
        'createdAt', j.created_at
      ) as row_json
    from public.jobs j
    join public.clients cl on cl.id = j.client_id
    cross join lateral (
      select count(*)::integer as joined_count
      from public.applications a
      where a.job_id = j.id
        and a.stage = 'joined'
    ) stats
    where j.status = 'open'
      and stats.joined_count < j.openings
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
