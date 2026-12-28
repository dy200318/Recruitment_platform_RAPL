-- =============================================================================
-- Right Advisors — Stage B Migration 0002: Foreign Key Covering Indexes
-- Resolves Supabase Performance Advisor lint 0001_unindexed_foreign_keys.
-- =============================================================================

create index if not exists idx_applications_agency_id on public.applications (agency_id);
create index if not exists idx_applications_stage on public.applications (stage);
create index if not exists idx_clients_agency_id on public.clients (agency_id);
create index if not exists idx_consent_records_agency_id on public.consent_records (agency_id);
create index if not exists idx_jobs_assigned_recruiter_id on public.jobs (assigned_recruiter_id);
create index if not exists idx_jobs_client_id on public.jobs (client_id);
create index if not exists idx_notes_agency_id on public.notes (agency_id);
create index if not exists idx_notes_author_id on public.notes (author_id);
create index if not exists idx_notifications_recipient_recruiter_id on public.notifications (recipient_recruiter_id);
create index if not exists idx_parsed_resumes_agency_id on public.parsed_resumes (agency_id);
create index if not exists idx_recruiters_agency_id on public.recruiters (agency_id);
create index if not exists idx_shortlist_items_application_id on public.shortlist_items (application_id);
create index if not exists idx_shortlists_agency_id on public.shortlists (agency_id);
create index if not exists idx_shortlists_created_by on public.shortlists (created_by);
create index if not exists idx_shortlists_job_id on public.shortlists (job_id);
create index if not exists idx_stage_history_agency_id on public.stage_history (agency_id);
create index if not exists idx_stage_history_from_stage on public.stage_history (from_stage);
create index if not exists idx_stage_history_to_stage on public.stage_history (to_stage);
