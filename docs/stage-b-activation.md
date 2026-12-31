# Stage B Activation Guide (Switching from Demo → Live Supabase)

Everything for Stage B is already written behind `DATA_SOURCE=supabase` while keeping the Render Static Site demo (`DATA_SOURCE=mock`) green.

## 1. Provision Supabase & Apply Schema
1. Create a new Supabase project.
2. Open **SQL Editor** and run:
   1. [`supabase/migrations/0001_init.sql`](../supabase/migrations/0001_init.sql)
   2. [`supabase/migrations/0002_fk_indexes.sql`](../supabase/migrations/0002_fk_indexes.sql)
   3. [`supabase/migrations/0003_consolidate_rls_policies.sql`](../supabase/migrations/0003_consolidate_rls_policies.sql) *(resolves the 6 `multiple_permissive_policies` advisor warnings)*
   4. [`supabase/migrations/0004_phase3_marketplace_tables.sql`](../supabase/migrations/0004_phase3_marketplace_tables.sql) *(adds `interviews`, `outbox_events`, `audit_logs`, `deletion_requests`, `applications.resume_id`, FTS/GIN indexes, and `list_open_jobs` RPC)*
   5. [`supabase/seed.sql`](../supabase/seed.sql) *(optional fictional dev seed)*
3. Verify RLS & 2-agency cross-tenant isolation using [`supabase/tests/rls_checklist.sql`](../supabase/tests/rls_checklist.sql).
4. Under **Authentication → Providers**, enable **Google** and **Email (Magic Link)**, add your production callback URL, and enable **Leaked Password Protection** under Auth security settings.

## 2. Configure Environment Variables
Copy `.env.example` → `.env.local` (or set on Render Web Service):
- `DATA_SOURCE=supabase`
- `APP_BASE_URL=https://your-app.onrender.com`
- `SUPABASE_URL=https://<project>.supabase.co`
- `SUPABASE_ANON_KEY=<anon-key>`
- `SERVICE_ROLE_KEY=<service-role-key>` *(server-only — never prefix with `NEXT_PUBLIC_`)*
- Optional: `SMTP_*` for live emails, `LLM_API_KEY` for AI resume parsing (falls back cleanly to `parseResumeHeuristic()` when unset).

## 3. Mount Thin API Route Wrappers (Server Mode Only)
All route wrappers are already written and typechecked in `templates/stage-b-api/`:
- **Versioned `/api/v1/` (Blueprint p. 11):**
  - `PATCH /api/v1/applications/[id]/status` → `handleMoveStage`
  - `POST /api/v1/resumes/upload-url` → `handleResumeUploadCheck` + signed URL
  - `POST /api/v1/shortlists/[token]/decisions` → `handleSubmitShortlistDecisions`
  - `GET` / `POST /api/v1/interviews` → list tenant interviews / `validateInterviewSchedule` + `public.interviews` insert + `applications.interview_at` sync + `outbox_events` enqueue
  - `GET /api/v1/jobs` → `listOpenJobsRemote`
  - `GET /api/v1/jobs/[id]` → single open job detail (`404` when closed/missing)
  - `POST /api/v1/jobs/[id]/applications` → authenticated candidate apply (`Idempotency-Key` + `UNIQUE (job_id, candidate_id)`)
  - `GET /api/v1/applications/me` → authenticated candidate's own applications (`list_my_applications`)
  - `GET /api/v1/organisations/[id]/candidates` → recruiter-only tenant-checked candidate search
  - `GET` / `PATCH /api/v1/candidates/me` → self-only profile read/update (field whitelisted)
- **Backward-compatible pilot aliases:**
  - `applications/move/route.ts`
  - `resumes/upload-url/route.ts`
  - `shortlists/decisions/route.ts`

Enable them in one command when deploying Stage B (`DATA_SOURCE=supabase`):
```powershell
pnpm run stage-b:enable
```
To return to Stage A static export (`DATA_SOURCE=mock`):
```powershell
pnpm run stage-b:disable
```

## 4. Deploy as Render Web Service
See [`render.yaml`](../render.yaml):
- **Build Command:** `pnpm install && pnpm run stage-b:enable && pnpm build`
- **Start Command:** `pnpm start`
- **Env:** `DATA_SOURCE=supabase` (`next.config.ts` automatically turns off `output: "export"`!)

## 5. Adding or Reordering Pipeline Stages Later
Stages live in `public.pipeline_stages` (`TEXT` keys, not a Postgres `ENUM`). To add e.g. `language_test`:
1. Add the row in a new migration `0002_add_language_test.sql` and update `allowed_next` on adjacent stages.
2. Add the matching entry in `lib/rules/stages.ts` (`ALL_STAGES`, `STAGE_META`, `ALLOWED_TRANSITIONS`).
3. Run `pnpm test` to verify all transition tests pass.
