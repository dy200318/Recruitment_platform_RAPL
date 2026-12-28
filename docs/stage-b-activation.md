# Stage B Activation Guide (Switching from Demo → Live Supabase)

Everything for Stage B is already written behind `DATA_SOURCE=supabase` while keeping the Render Static Site demo (`DATA_SOURCE=mock`) green.

## 1. Provision Supabase & Apply Schema
1. Create a new Supabase project.
2. Open **SQL Editor** and run:
   1. [`supabase/migrations/0001_init.sql`](../supabase/migrations/0001_init.sql)
   2. [`supabase/seed.sql`](../supabase/seed.sql) *(optional fictional dev seed)*
3. Verify RLS isolation using [`supabase/tests/rls_checklist.sql`](../supabase/tests/rls_checklist.sql).
4. Under **Authentication → Providers**, enable **Google** and **Email (Magic Link)** and add your production callback URL.

## 2. Configure Environment Variables
Copy `.env.example` → `.env.local` (or set on Render Web Service):
- `DATA_SOURCE=supabase`
- `APP_BASE_URL=https://your-app.onrender.com`
- `SUPABASE_URL=https://<project>.supabase.co`
- `SUPABASE_ANON_KEY=<anon-key>`
- `SERVICE_ROLE_KEY=<service-role-key>` *(server-only — never prefix with `NEXT_PUBLIC_`)*
- Optional: `SMTP_*` for live emails, `LLM_API_KEY` for AI resume parsing (falls back cleanly to `parseResumeHeuristic()` when unset).

## 3. Mount Thin API Route Wrappers (Server Mode Only)
Because `output: "export"` fails on dynamic `app/api/*` routes during Stage A static builds, all logic lives cleanly in [`lib/server/handlers.ts`](../lib/server/handlers.ts). Once switched to a Node web service (`DATA_SOURCE=supabase`), add thin wrappers:
- `app/api/applications/[id]/move/route.ts` → `handleMoveStage`
- `app/api/resumes/upload-url/route.ts` → `handleResumeUploadCheck` + signed URL
- `app/api/shortlists/[token]/decisions/route.ts` → `handleSubmitShortlistDecisions`

## 4. Deploy as Render Web Service
- **Build Command:** `pnpm install && pnpm build`
- **Start Command:** `pnpm start`
- **Env:** `DATA_SOURCE=supabase` (`next.config.ts` automatically turns off `output: "export"`!)

## 5. Adding or Reordering Pipeline Stages Later
Stages live in `public.pipeline_stages` (`TEXT` keys, not a Postgres `ENUM`). To add e.g. `language_test`:
1. Add the row in a new migration `0002_add_language_test.sql` and update `allowed_next` on adjacent stages.
2. Add the matching entry in `lib/rules/stages.ts` (`ALL_STAGES`, `STAGE_META`, `ALLOWED_TRANSITIONS`).
3. Run `pnpm test` to verify all transition tests pass.
