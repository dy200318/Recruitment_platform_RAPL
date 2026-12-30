-- =============================================================================
-- Right Advisors — Stage B Migration 0007: Least-Privilege Table Grants
--
-- Defense-in-depth hardening:
--   - All unauthenticated flows (`get_public_shortlist`,
--     `submit_shortlist_decisions`, `list_open_jobs`) run strictly via explicit
--     SECURITY DEFINER RPCs; `anon` has zero direct REST table queries.
--   - Revokes Supabase's default full grants (including TRUNCATE, which bypasses
--     RLS) from `anon` on all `public` tables, and revokes TRUNCATE / TRIGGER /
--     REFERENCES from `authenticated`.
--   - Locks down default privileges so future `public` tables inherit the same
--     least-privilege baseline.
-- =============================================================================

revoke all privileges on all tables in schema public from anon;
revoke truncate, trigger, references on all tables in schema public from authenticated;

alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke truncate, trigger, references on tables from authenticated;
