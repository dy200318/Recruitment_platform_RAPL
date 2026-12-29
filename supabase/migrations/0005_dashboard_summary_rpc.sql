-- =============================================================================
-- Right Advisors — Stage B Migration 0005: Lightweight Dashboard Summary RPC
--
-- Performance optimization (Phase 7B): replaces loading all 11 tables on
-- `/dashboard` with a single paginated SQL RPC returning WorkIndia-style
-- 3-bucket counts (`responsesCount`, `hotLeadsCount`, `matchedDbCount`)
-- strictly scoped to the authenticated recruiter's `agency_id`.
-- =============================================================================

create or replace function public.get_job_dashboard_page(
  p_limit integer default 10,
  p_offset integer default 0,
  p_query text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_rec public.recruiters;
  v_limit integer := least(greatest(coalesce(p_limit, 10), 1), 50);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_q text := nullif(trim(coalesce(p_query, '')), '');
  v_total integer;
  v_items jsonb;
begin
  v_rec := public.current_recruiter();
  if v_rec.id is null then
    raise exception 'Unauthorized: recruiter account required';
  end if;

  select count(*) into v_total
  from public.jobs j
  join public.clients cl on cl.id = j.client_id
  where j.agency_id = v_rec.agency_id
    and (
      v_q is null
      or j.title ilike '%' || v_q || '%'
      or j.location ilike '%' || v_q || '%'
      or j.category ilike '%' || v_q || '%'
      or cl.name ilike '%' || v_q || '%'
    );

  select coalesce(jsonb_agg(row_json order by created_at desc), '[]'::jsonb)
  into v_items
  from (
    select
      j.created_at,
      jsonb_build_object(
        'id', j.slug,
        'title', j.title,
        'category', j.category,
        'location', j.location,
        'openings', j.openings,
        'status', j.status,
        'compensation', j.compensation,
        'createdAt', j.created_at,
        'clientName', cl.name,
        'recruiterName', coalesce(r.full_name, 'Unassigned'),
        'responsesCount', (
          select count(*) from public.applications a
          where a.job_id = j.id
        ),
        'hotLeadsCount', (
          select count(*) from public.applications a
          where a.job_id = j.id
            and a.stage in ('screened', 'submitted', 'client_shortlisted', 'interview', 'offer')
        ),
        'matchedDbCount', (
          select count(*) from public.candidates c
          where c.agency_id = v_rec.agency_id
            and not exists (
              select 1 from public.applications a2
              where a2.job_id = j.id and a2.candidate_id = c.id
            )
            and (
              c.city ilike '%' || split_part(j.location, ',', 1) || '%'
              or c.current_title ilike '%' || split_part(j.title, ' ', 1) || '%'
              or exists (
                select 1 from unnest(c.skills) sk
                where j.title ilike '%' || sk || '%'
                   or j.category ilike '%' || sk || '%'
              )
            )
        )
      ) as row_json
    from public.jobs j
    join public.clients cl on cl.id = j.client_id
    left join public.recruiters r on r.id = j.assigned_recruiter_id
    where j.agency_id = v_rec.agency_id
      and (
        v_q is null
        or j.title ilike '%' || v_q || '%'
        or j.location ilike '%' || v_q || '%'
        or j.category ilike '%' || v_q || '%'
        or cl.name ilike '%' || v_q || '%'
      )
    order by j.created_at desc
    limit v_limit
    offset v_offset
  ) sub;

  return jsonb_build_object(
    'totalJobs', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'items', v_items
  );
end;
$$;

revoke all on function public.get_job_dashboard_page(integer, integer, text) from public, anon;
grant execute on function public.get_job_dashboard_page(integer, integer, text) to authenticated;
