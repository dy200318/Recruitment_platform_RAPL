-- =============================================================================
-- Right Advisors — Stage B Migration 0011: Allow Candidates to Clear Own Alerts
--
-- Replaces `notifications_recruiter_delete` with a single consolidated
-- `notifications_delete` policy matching `notifications_select` / `update`:
--   - Recruiters can delete agency notifications (`recipient_candidate_id is null`)
--   - Candidates can delete strictly their own notifications
-- =============================================================================

drop policy if exists "notifications_recruiter_delete" on public.notifications;
drop policy if exists "notifications_delete" on public.notifications;

create policy "notifications_delete"
  on public.notifications for delete
  to authenticated
  using (
    (recipient_candidate_id is null and agency_id = (select public.current_agency_id()))
    or exists (
      select 1 from public.candidates c
      where c.id = recipient_candidate_id
        and c.auth_user_id = (select auth.uid())
    )
  );
