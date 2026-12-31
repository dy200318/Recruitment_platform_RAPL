# Day Log — Solo Prototype Build

## Day 1 — Setup + Core Screens (Stage A)
**Done when:** Dashboard and board clickable; stage-rule tests pass.

- **Done:**
  - Next.js + TypeScript + Tailwind + shadcn-style UI scaffolded at workspace root
  - `AppShell`, responsive sidebar, persistent `"Prototype — sample data"` banner, visible role switcher (`Recruiter / Client / Candidate`)
  - Shared stage rules (`lib/rules/stages.ts`) + Vitest unit tests (`tests/stages.test.ts`)
  - Mock data seed: 30 fictional candidates, 5 jobs, 3 clients, 2 recruiters, 1 pending shortlist (`demo-shortlist-01`), 1 full timeline (`cand-01`)
  - Single data-layer boundary (`lib/data/index.ts`) + in-memory React context store (`lib/store/demo-store.tsx`)
  - Screen 1 (`/dashboard`): KPI cards, per-job stacked stage bars, searchable mandate list, Today & awaiting action list
  - Screen 2 (`/jobs/[id]`): 9-column `dnd-kit` Kanban pipeline board, blocked-move error banner + toast, mobile stage selector fallback, shortlist selection mode
  - Day 2 route stubs wired (`/candidates/[id]`, `/s/[token]`, `/portal`)
- **Blocked:** None. `pnpm test` (9/9 passed) and `pnpm build` (42/42 static pages exported to `./out`, zero TS/lint errors) both passed.
- **Note:** `next/font/google` switched to an offline-safe system font stack (`font-sans`) so builds stay fast and deterministic without external network access.
- **Tomorrow (Day 2):** Screen 3 candidate profile/drawer, Screen 4 client shortlist page (accept/reject updating board), Screen 5 candidate portal (mocked), mobile polish, static deploy, 10-min demo script.

## Day 2 — Remaining Screens + Demo Script (Stage A)
**Done when:** Public demo URL (or verified static `./out` build) works on laptop and phone; demo script ready.

- **Done:**
  - Screen 3 (`/candidates/[id]` + slide-over drawer from pipeline board): header details, contact strip, parsed resume with `"AI-extracted — confirm"` tag & confirm action, merged stage+note timeline, live add-note form, WhatsApp click-to-chat / Email / Download sample CV
  - Screen 4 (`/s/[token]`): client-facing shortlist with permitted fields only (hides private contact & notes), Accept / Reject / Comment, Submit updating recruiter board badges & candidate timeline notes, supports newly created in-memory shortlists
  - Screen 5 (`/portal`): mobile-first candidate portal with mocked Google/email sign-in, mandatory `consent-v1.0` checkbox, PDF/DOCX ≤ 5 MB upload validation, simulated parse & editable profile review, live synced application progress stepper
  - Mobile polish on role switcher & responsive drawer/board layouts
  - 10-minute demo script written (`demo-script.md`)
- **Blocked:** None. `pnpm test` (10/10 passed), `pnpm exec tsc --noEmit` (0 errors), and `pnpm run build` (42/42 static pages exported to `./out`, zero TS/lint errors) all passed.
- **Deployed:** Pushed to GitHub (`dy200318/Recruitment_platform_RAPL`, branch `main`) and live on Render Static Site: https://right-advisors-demo.onrender.com/
- **Confirmed Policy Decision (Prototype):** **Option A** — keep one-step rollback across `Sourced ↔ Screened ↔ Submitted ↔ Client shortlisted ↔ Interview` for fixing daily mistakes; keep **`Offer`** forward/exit-only (`Joined`, `Rejected`, `Withdrawn`) and **`Joined`** terminal. (Already implemented in `lib/rules/stages.ts`.)
- **Tomorrow (Day 3):** Discussion meeting using `demo-script.md` and Section 12.2 decision checklist; capture signed-off scope sheet.

## Days 3–5 Advance Work — Stage B Foundation (Behind `DATA_SOURCE=supabase`)
**Done when:** Stage A static build stays green while Day 3 scope sheet, flexible Supabase schema/RLS/seed, shared privacy & upload rules, and Stage B adapter are in place.

- **Done:**
  - Fixed React hydration mismatch (`#418`) by making `formatShortDate` / `formatDateTime` deterministic in `Asia/Kolkata` (`lib/utils.ts`) + reset file input in `portal-view.tsx`
  - Added `docs/stage-b-scope.md` (Section 12.2 decision checklist, sign-off sheet, Stage B exit criteria)
  - Added `supabase/migrations/0001_init.sql` (flexible `pipeline_stages` table — easy to add *Language Test*, *Documents*, *Visa* later — multi-tenant `agency_id` RLS, append-only `stage_history` & `consent_records`, private `resumes` bucket rules, optimistic-locking `move_application_stage`, token-gated `get_public_shortlist` & `submit_shortlist_decisions` RPCs with recruiter `notifications`)
  - Added `supabase/seed.sql` (fictional dev seed matching Stage A agencies, recruiters, clients, and 5 jobs)
  - Added shared `lib/rules/privacy.ts` (`projectPublicShortlistCandidate`, `validateResumeUpload`, `validateConsentRecord`) and wired `validateResumeUpload` into `portal-view.tsx`
  - Added Stage B adapter `lib/data/supabase/env.ts` & `lib/data/supabase/index.ts` (zero extra deps; feature-flagged behind `DATA_SOURCE=supabase`)
  - Added `tests/stage-b-rules.test.ts` covering privacy projection, upload validation, consent checks, Supabase env check, and IST date formatting
- **Next:** Sign off scope sheet, provision live Supabase project, apply `0001_init.sql` + `seed.sql`, and run live RLS isolation tests before uploading any real candidate data.

## Days 6–8 Advance Work — Stage B Backend Services & RLS Verification Kit
**Done when:** Auth, email, resume parser, server handlers, activation guide, and SQL RLS checklist are in place with zero regressions to Stage A static export.

- **Done:**
  - Marked `docs/stage-b-scope.md` approved to proceed without a meeting (28 Dec 2026) and documented full Stage B env vars in `.env.example`
  - Added `lib/data/supabase/auth.ts` (Google OAuth URL builder, magic-link OTP sender, user & recruiter lookup)
  - Added `lib/services/email.ts` (HTML-escaped client shortlist invite & recruiter decision alert builders with safe preview fallback when SMTP is unset)
  - Added `lib/services/resume-parser.ts` (LLM JSON adapter with strict normalization, offline heuristic fallback, and forced `confirmed: false`)
  - Added `lib/server/handlers.ts` (stage-move rule guard, consent + path-traversal-safe upload path builder, shortlist decision + email orchestration)
  - Added `docs/stage-b-activation.md` (Render Web Service activation & adding future stages guide)
  - Added `supabase/tests/rls_checklist.sql` (live SQL verification for all 14 RLS tables, private bucket, anon blocks, and append-only triggers)
  - Added `tests/stage-b-services.test.ts`
- **Next:** Connect a live Supabase project, run `0001_init.sql` + `seed.sql` + `rls_checklist.sql`, configure Auth/SMTP/LLM env vars, and mount thin `app/api/*` wrappers with `DATA_SOURCE=supabase`.

## Stage B Live Database Provisioned (28 Dec 2026)
- **Supabase Project:** `right-advisors-stage-b` (`duetwiflvuanturnegxt`, region `ap-south-1`, `ACTIVE_HEALTHY`)
- **API URL:** `https://duetwiflvuanturnegxt.supabase.co` (saved in gitignored `.env.local` with publishable key; `DATA_SOURCE` remains `mock` until Stage B server routes & Auth are mounted)
- **Applied:** `init_schema_and_rls` migration (fixed reserved-keyword column `current_role` → `current_title` in `candidates` & `0001_init.sql`) + `0002_fk_indexes.sql` (18 foreign-key covering indexes) + fictional `seed.sql`
- **Verified:** 9 `pipeline_stages`, 1 agency, 2 recruiters, 3 clients, 5 jobs, 14/14 RLS tables, private `resumes` bucket (5 MB PDF/DOCX), 2 append-only triggers, `anon` blocked on all private tables (`0` rows returned), `security` advisor clean except expected `SECURITY DEFINER` RPC notices.
- **Stage B Auth & API Wiring (Days 9–10 prep):**
  - Added `/login` (`components/auth/login-view.tsx`) and `/auth/callback` (`app/auth/callback/page.tsx`) — demo-safe in mock mode, live Google/magic-link Auth in `DATA_SOURCE=supabase`
  - Added typed Stage B API route wrappers in `templates/stage-b-api/` (`applications/move`, `resumes/upload-url`, `shortlists/decisions`) + `scripts/toggle-stage-b-api.mjs` (`pnpm run stage-b:enable` / `stage-b:disable`)
  - Added `render.yaml` Blueprint covering Stage A Static Site & Stage B Web Service cutover
- **Stage B Live Persistence Complete:**
  - Live Web Service: `https://recruitment-platform-rapl.onrender.com/` (Auth + Custom SMTP Magic Link verified for `dy3162227@gmail.com`, linked as `admin` in `public.recruiters`)
  - Fixed Next.js client/server `NEXT_PUBLIC_DATA_SOURCE` hydration mismatch & `getSupabaseConfig` client env inlining
  - Added `lib/data/supabase/live-db.ts` and wired dual-mode `DemoStore` (`DATA_SOURCE=supabase` reads/writes live Postgres tables & RPCs; `DATA_SOURCE=mock` stays 100% intact)
  - Added live status banners, Sign in/out/Refresh controls, and `+ Add candidate` modal on live pipeline boards

## 29 Dec 2026 — Blueprint Reconciliation & Phase 1 (Tracks A + B)
**Done when:** Formal Blueprint deliverables (`prd.md`, `system-design.md`, `openapi.yaml`) drafted against the 16 Dec 2026 Blueprint, P0 live workflow & email bugs fixed, Stage A static export & Stage B server checks green.

- **Track A — Formal Blueprint Deliverables (pp. 16–17):**
  - Added [`docs/prd.md`](./docs/prd.md) (goals, competitor matrix, P0/P1/P2 scope, Journeys A–C, NFRs, open stakeholder decisions)
  - Added [`docs/system-design.md`](./docs/system-design.md) (modular monolith architecture, ERD diff vs. `0001_init.sql`, ADRs 001–003, security/advisor findings, capacity ladder, testing matrix, risk register)
  - Added [`docs/openapi.yaml`](./docs/openapi.yaml) (OpenAPI 3.1 contract skeleton for `/api/v1`)
- **Track B — P0 Bug Fixes & Live Workflow Wiring (pp. 10–12):**
  - Fixed shortlist decision email bug in `lib/server/handlers.ts` via `resolveDecisionEmailEntries()` so multiple candidates sharing a decision keep their distinct names (regression test added)
  - Wired unauthenticated live Client Shortlist (`/s/[token]`) via `getPublicShortlistRemote` & `submitShortlistDecisionsRemote` in `components/shortlist/shortlist-view.tsx` (URL `routeToken` honored in live mode; internal board links hidden for unauthenticated clients)
  - Removed hardcoded Stage A routes in live mode across `sidebar.tsx`, `pipeline-board.tsx`, `today-list.tsx`, and `role-switcher.tsx`
  - Moved `sanitizeFileName` / `buildSafeResumeStoragePath` into `lib/rules/privacy.ts` (re-exported from `handlers.ts`) so client bundles stay clean
  - Wired live Workflow A private resume upload (`resumes` bucket) + append-only `consent_records` write + `parsed_resumes` insert (`confirmed: false`) in `lib/data/supabase/live-db.ts`, `lib/store/demo-store.tsx`, and `components/portal/portal-view.tsx`
  - Wired live 5-minute signed URL download in `components/candidate/candidate-profile-view.tsx` via `createSignedResumeUrlRemote` when `storagePath` exists
  - Checked `moveApplicationStageRemote` return status during `createShortlist` screened auto-promotion
  - Supported `rawCandidates[0].agency_id` fallback in `fetchLiveDatabase` for candidate-self sessions
- **Next (Phase 2):** Version `/api/v1` route handlers, add 2-agency negative RLS isolation tests, consolidate 6 `multiple_permissive_policies` warnings, enable Supabase Auth leaked-password protection, and add `.github/workflows/ci.yml`.

## 29 Dec 2026 — Phase 2 (ESLint, `/api/v1`, RLS Hardening & CI)
**Done when:** ESLint passes cleanly with zero warnings/errors, versioned `/api/v1` templates + unit tests compile in server build, `0003_consolidate_rls_policies.sql` + 2-agency isolation test suite + CI workflow ready, and Stage A + Stage B builds pass.

- **Done:**
  - Added `.eslintrc.json` extending `next/core-web-vitals` and `next/typescript` (zero extra deps; verified clean pass)
  - Added `lib/server/http.ts` (`extractBearerToken`, `apiJson`, `apiError` `{ error, code }` envelope with `Cache-Control: no-store`, `mapStageMoveStatusToCode`, `parseJsonObject`, `parseShortlistDecisions`) + `tests/stage-b-http.test.ts`
  - Added versioned routes in `templates/stage-b-api/v1/` (`applications/[id]/status`, `resumes/upload-url`, `shortlists/[token]/decisions`) while keeping legacy pilot aliases for backward compatibility
  - Added `supabase/migrations/0003_consolidate_rls_policies.sql` (applied on `duetwiflvuanturnegxt` as `consolidate_rls_policies` after passing 2-agency `BEGIN ... ROLLBACK` dry run)
  - Expanded `supabase/tests/rls_checklist.sql` into a 2-agency negative cross-tenant isolation test suite inside `BEGIN ... ROLLBACK` (using explicit `v_blocked` flags so `FAIL:` raises can never be swallowed) — **passed on live Supabase**
  - Added `.github/workflows/ci.yml` (lint, `tsc --noEmit`, Vitest, Stage B server build, Stage A static build) and updated `docs/stage-b-activation.md`
- **Remaining manual Auth setting:** Enable **Leaked Password Protection** in Supabase Auth settings.
- **Next (Phase 3):** Additive migration (`interviews`, `outbox_events`, `audit_logs`, `deletion_requests`, immutable `resume_id` snapshot FK), candidate job discovery/apply, recruiter Postgres FTS candidate search, interview scheduling, and real SMTP transport in `lib/services/email.ts`.

## 29 Dec 2026 — Phase 3 (Marketplace P0 Foundations & Email Transport)
**Done when:** Additive migration `0004` dry-runs cleanly, job discovery (`/jobs`), candidate search (`/candidates`), interview scheduling UI, `/api/v1/interviews`, and Resend HTTPS email transport pass lint, tests, typecheck, and both builds.

- **Done:**
  - Added [`supabase/migrations/0004_phase3_marketplace_tables.sql`](./supabase/migrations/0004_phase3_marketplace_tables.sql): `applications.resume_id`, `interviews`, `outbox_events`, append-only `audit_logs`, `deletion_requests`, immutable Postgres FTS & `skills` GIN indexes, and safe `list_open_jobs` RPC (single RLS policy per role/action) — **applied & verified on `duetwiflvuanturnegxt`**
  - Added Resend HTTPS API dispatch in `lib/services/email.ts` (`RESEND_API_KEY` + `SMTP_FROM`), preserving `configured` (SMTP host) and `preview` fallbacks with zero extra npm deps; updated `.env.example`
  - Added `validateInterviewSchedule()` in `lib/server/handlers.ts` and `templates/stage-b-api/v1/interviews/route.ts`
  - Built Candidate Job Discovery & Apply (`/jobs` — `components/jobs/job-discovery-view.tsx`) backed by `listOpenJobsRemote` (anonymous live) or store + `applyToJob` with duplicate guard
  - Built Recruiter Candidate Directory (`/candidates` — `components/candidate/candidate-directory-view.tsx`) with search, city, stage, and max-notice filters
  - Added inline **Schedule interview** form in `components/candidate/candidate-profile-view.tsx` wired to `scheduleInterview` (`applications.interview_at` + timeline note)
  - Added `/jobs` and `/candidates` entries to `components/shell/sidebar.tsx`
  - Added regression tests for interview validation and Resend/SMTP/error email dispatch in `tests/stage-b-services.test.ts`
- **Next:** Review & apply `0004_phase3_marketplace_tables.sql` to live Supabase when ready, then start Phase 4 (Admin console, consent export/deletion UI, Playwright E2E, k6 baseline, Sentry/logging).

## 29 Dec 2026 — Phase 4 (Admin, Privacy Ops, Logging & Operational Readiness)
**Done when:** Structured PII-redacting logger, GDPR/DPDP JSON export (excluding private notes), `/admin` governance view, k6 baseline, HTTP smoke script, and operational runbook pass lint, tests, typecheck, and both builds.

- **Done:**
  - Added `lib/services/logger.ts` (JSON structured logging with recursive secret/email/bearer redaction)
  - Added `buildCandidateDataExport()` in `lib/rules/privacy.ts` (excludes internal recruiter notes/history/storage paths)
  - Added `fetchGovernanceRecordsLive`, `insertAuditLogLive`, `createDeletionRequestLive`, and `updateDeletionRequestStatusLive` in `lib/data/supabase/live-db.ts` + exposed `liveAgencyId` in `lib/store/demo-store.tsx`
  - Built `/admin` (`app/admin/page.tsx`, `components/admin/admin-view.tsx`) and linked in `components/shell/sidebar.tsx` for recruiter role
  - Added `tests/load/baseline.k6.js`, `scripts/smoke-check.mjs`, `docs/runbook.md`, and `tests/phase4-services.test.ts`
- **Manual dashboard steps remaining:** Enable **Leaked Password Protection** and **MFA** (for `admin`/`lead` recruiters) in Supabase Auth settings; optionally configure `RESEND_API_KEY` + `SMTP_FROM` on Render for live emails.
- **Deployed & verified:** Pushed `8d107a7` (`main`), Render live (`https://recruitment-platform-rapl.onrender.com`), `scripts/smoke-check.mjs` passed **7/7 routes (HTTP 200)**, and manual walkthrough completed on 29 Dec 2026.

## 29 Dec 2026 — Phase 5 (Remaining `/api/v1`, Audited CSV Export, Duplicate Guard & Team View)
**Done when:** Remaining `/api/v1` templates (`jobs`, `jobs/[id]/applications`, `candidates/me`), formula-safe audited CSV export, duplicate-email guard, recruiter team view, tests, lint, typecheck, and both builds pass.

- **Done:**
  - Added `/api/v1` templates: `jobs/route.ts`, `jobs/[id]/applications/route.ts` (`Idempotency-Key` + `409 DUPLICATE_APPLICATION`), and `candidates/me/route.ts` (`GET`/`PATCH` with strict field whitelist)
  - Added `extractIdempotencyKey()` and `whitelistCandidateMePatch()` in `lib/server/http.ts`
  - Added formula-injection-safe CSV builder in `lib/rules/csv.ts` and wired audited **Export CSV** on `/candidates` (logs `candidate.export_csv` to `audit_logs`, omits private email/phone columns)
  - Added live duplicate-email alert in `components/pipeline/add-candidate-modal.tsx` linking to existing candidate profiles
  - Added **Team members & roles** overview card on `/admin`
  - Added `tests/phase5-features.test.ts` and updated `docs/stage-b-activation.md`

## 29 Dec 2026 — Phase 6 (Reference UX Direction: Royal-Blue Theme, Hiring Order Tracker & Calendar Picker)
**Done when:** Royal-blue / crisp-white palette applied, `/s/[token]` upgraded to Hiring Order 4-step tracker with Card/Table views + bulk confirm (keeping phone/expected pay strictly hidden on unauthenticated public links), calendar tear-off interview picker + slot chips + Google Calendar URL live, location/search hero headers added, and lint/tests/types/both builds pass.

- **Done:**
  - Updated `app/globals.css` & `tailwind.config.ts` to royal-blue (`#2b3f96` / `#354cb0` / `#1d6fe2`) + emerald (`#15803d`) + crisp cool-white canvas
  - Added `getCalendarTileParts`, `buildGoogleCalendarUrl`, `formatHiringCode`, and `formatExpiryCountdown` in `lib/utils.ts` + `tests/phase6-ui-helpers.test.ts`
  - Upgraded `components/shortlist/shortlist-view.tsx` with royal-blue Hiring Order hero, 4-step progress tracker, hydration-safe expiry countdown, `Cards` / `Table` view toggle, PDF chip, `Confirm all pending →` bulk action, and strict privacy gating (`Expected pay` & `CALL` shown only on authenticated store views)
  - Upgraded `components/candidate/candidate-profile-view.tsx` with tear-off calendar tile, 1-click IST slot chips, `Add / View on Google Calendar` link, Job Post Information box, `Schedule Interview` / `Cancel Interview` (`cancelInterview` added in `demo-store.tsx` + nullable `scheduleInterviewLive`), and amber WhatsApp chat bar
  - Upgraded `/jobs` and `/candidates` with royal-blue location dropdown + rounded search hero bars
  - Also fixed `Unexpected end of JSON input` on Supabase `Prefer: return=minimal` responses (`24bc0a0` pushed earlier)

## 29 Dec 2026 — Phase 7 (WorkIndia-Inspired UX & Query Optimization)
**Done when:** Lean full-width top-nav shell frees 256px on desktop, dashboard renders 3-bucket diagnostic job cards with inline `See Why →`, nudge card, `?view=hot` / `?q=` deep links, pagination, floating `? Help` pill, `0005_dashboard_summary_rpc.sql` dry-runs cleanly, and lint/tests/types/both builds pass.

- **Done:**
  - Replaced desktop 256px left rail with lean single-row top bar in `components/shell/topbar.tsx`, `app-shell.tsx`, and `sidebar.tsx` (`drawerOnly` keeps mobile/mandates drawer intact)
  - Added floating bottom-right `? Help` pill (`components/shell/help-fab.tsx`) and WorkIndia-style `Pagination` (`components/ui/pagination.tsx`)
  - Added pure helpers in `lib/rules/job-insights.ts` (`computeJobHealthMetrics`, `paginateItems`, `getPaginationRange`) + `tests/phase7-optimization.test.ts`
  - Upgraded `components/dashboard/dashboard-view.tsx` with 3-bucket job cards (`Responses` / `Hot Leads` / `Candidates •`), inline diagnostic strip (`See Why →`), unconfirmed-resume inline nudge card, and pagination (`pageSize = 5`)
  - Wired `?q=` quick search initialization in `candidate-directory-view.tsx`, `?view=hot` filtered mode in `pipeline-board.tsx`, and pagination on `/jobs` and `/candidates`
  - Added `supabase/migrations/0005_dashboard_summary_rpc.sql` (`get_job_dashboard_page`, recruiter-only — **applied & verified on `duetwiflvuanturnegxt`**, `anon` blocked)

## 29 Dec 2026 — Phase 9 (Server-Side Pagination, Live RPC Wiring & Predictive Search Scaling)
**Done when:** `/dashboard` reads paginated 3-bucket counts from live `get_job_dashboard_page` RPC (`0005`), `/candidates` paginates directly against PostgREST (`Prefer: count=exact`, `Content-Range`), predictive search debounces targeted server-side queries (6 rows over the wire), PostgREST filter sanitization is tested, and lint/tests/types/both builds pass.

- **Done:**
  - Added `escapePostgrestFilterTerm`, `parseContentRangeTotal`, `fetchDashboardPageLive`, `fetchCandidatesPageLive`, and `searchCandidateSuggestionsLive` in `lib/data/supabase/live-db.ts`
  - Wired `components/dashboard/dashboard-view.tsx` to live `get_job_dashboard_page` RPC (with store fallback during initial load / mock mode)
  - Wired `components/candidate/candidate-directory-view.tsx` to server-side paginated PostgREST queries (`limit = 10`, exact `Content-Range` total) when `stageFilter === "all"` in live mode
  - Wired `components/candidate/predictive-search.tsx` to debounced server-side candidate suggestions (200 ms, stale-response guard) in live mode
  - Added `tests/phase9-scaling.test.ts`

## 29–30 Dec 2026 — Phase 10 (Anti-Ghost-Job Auto-Close Enforcement)
**Done when:** Filled mandates (`joined_count >= openings`) automatically close in Postgres & mock store, `list_open_jobs` hides filled roles and exposes `remainingOpenings`, `/jobs` shows remaining slots, `/jobs/[id]` shows filled/remaining status & sign-in prompt when logged out, and lint/tests/types/both builds pass.

- **Done:**
  - Added `supabase/migrations/0006_auto_close_filled_jobs.sql` (`trg_auto_close_filled_job` trigger with `revoke all ... from public, anon, authenticated` + backfill + updated `list_open_jobs` filtering `joined_count < openings` and returning `remainingOpenings` / `joinedCount`) — **applied & verified on `duetwiflvuanturnegxt` (`auto_close_filled_jobs`; `job-nursing-de` with 9/8 joined backfilled to `closed`, 5 open jobs remaining)**
  - Added `getJoinedCount`, `getRemainingOpenings`, and `isJobFilled` in `lib/rules/job-insights.ts` + auto-close inside `applyMoveStage` (`lib/data/mock/index.ts`)
  - Wired remaining-openings guards, pills, and auto-close toast in `lib/store/demo-store.tsx`, `components/jobs/job-discovery-view.tsx`, and `components/pipeline/pipeline-board.tsx`
  - Added `tests/phase10-anti-ghost-job.test.ts`

## 30 Dec 2026 — Phase 11 (Security & Infra Hardening)
**Done when:** Baseline HTTP security headers configured (`X-Powered-By` disabled), unauthenticated shortlist API email-relay/phishing-link risk closed, resume signed-URL path prefix validated, `anon` excess table grants revoked in Supabase, dependency audit reviewed, and lint/tests/types/both builds pass.

- **Done:**
  - Verified live Render Web Service mounts `/api/v1/jobs/` (`HTTP 200`, excluding closed `job-nursing-de` and exposing `remainingOpenings`); confirmed `18/18` RLS tables enabled and private `resumes` bucket (`5 MB`, PDF/DOCX only, 6 authenticated policies)
  - Hardened `next.config.ts` (`poweredByHeader: false` + `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`, baseline `Content-Security-Policy` for Stage B server mode)
  - Added `supabase/migrations/0007_harden_table_grants.sql` (`anon_grants = 0`, revoked `TRUNCATE/TRIGGER/REFERENCES` from `authenticated`, locked default privileges) — **applied & verified on `duetwiflvuanturnegxt`**
  - Closed unauthenticated email-relay / phishing-link risk in `templates/stage-b-api/v1/shortlists/[token]/decisions/route.ts` & legacy `shortlists/decisions/route.ts` (`SHORTLIST_ALERT_EMAIL` env var + fixed `/dashboard` `boardUrl`), added `sanitizeInternalPath()` in `lib/server/handlers.ts` and empty-recipient guard in `lib/services/email.ts`, and validated `<agencyId>/<candidateId>/` prefix on resume `signed_read_url` routes
  - Documented `SHORTLIST_ALERT_EMAIL` in `.env.example` and added unit tests in `tests/stage-b-services.test.ts`
  - Audited production deps (`pnpm audit --prod`): 4 build-time transitive PostCSS advisories via `next` (2 high, 2 moderate; patched in `postcss >= 8.5.23`) — pending override/upgrade decision
- **Manual dashboard items remaining:** Enable Supabase Auth **Leaked Password Protection** & **MFA** for `admin`/`lead` recruiters; optionally configure `RESEND_API_KEY` + `SMTP_FROM` + `SHORTLIST_ALERT_EMAIL` and `LLM_API_KEY` on Render.

## 30 Dec 2026 — Phase 13 (Standalone Candidate Login & Self-Onboarding)
**Done when:** Dedicated `/portal/login/` page live with consent gating, role-aware `/login/` tabs & redirects, `ensure_candidate_profile` + `apply_to_open_job` RPCs applied & restricted to `authenticated`, signed-in candidates can browse & apply on `/jobs/`, and lint/tests/types/both builds pass.

- **Done:**
  - Added `supabase/migrations/0008_candidate_self_onboarding.sql` (`ensure_candidate_profile` with confirmed-email row claiming + deduplicated `consent_records`, and `apply_to_open_job` with anti-ghost-job check + `auth.uid()` scoping; revoked from `public, anon`) — **applied on `duetwiflvuanturnegxt`**
  - Added `lib/rules/auth-routing.ts` + `tests/phase12-candidate-login.test.ts`
  - Built dedicated `/portal/login/` (`app/portal/login/page.tsx`, `components/auth/candidate-login-view.tsx`) and added **Candidate | Recruiter** tab switchers + role-aware `"Already signed in"` routing on `components/auth/login-view.tsx`
  - Updated `app/auth/callback/page.tsx` to self-onboard candidates from `sessionStorage` consent context before routing (`recruiter → /dashboard/`, `candidate → /portal/`)
  - Updated `lib/data/supabase/live-db.ts`, `lib/store/demo-store.tsx` (`liveIsRecruiter`, `ensureCandidateSelfProfile`, auto-candidate role switching, candidate `applyToOpenJobRpcLive`), `components/portal/portal-view.tsx`, `components/jobs/job-discovery-view.tsx` (public feed for signed-in candidates), and `components/shell/topbar.tsx` (dual Candidate/Recruiter sign-in links)

## 30 Dec 2026 — Phase 14 (Silent Apply, Candidate Notifications & Applied Jobs Tracker)
**Done when:** Applying never flashes a full-page loading state, toasts and persistent notifications name the exact job applied to for both recruiter and candidate, candidates have a live notification bell + stage-move alerts, `/jobs/` has an `Applied Jobs` tab backed by `list_my_applications`, and lint/tests/types/both builds pass.

- **Done:**
  - Added `supabase/migrations/0009_candidate_notifications_and_applied.sql` (`recipient_candidate_id` + single-policy-per-action RLS on `notifications`, updated `apply_to_open_job` & `move_application_stage` notifications naming the exact job, and `list_my_applications()` RPC) — **applied on `duetwiflvuanturnegxt`**
  - Added `refreshLiveData({ silent: true })`, job-named apply toast + mock notification, and unified `myApplications` in `lib/store/demo-store.tsx` + `lib/data/supabase/live-db.ts`
  - Enabled `<NotificationsMenu />` for candidates in `components/shell/topbar.tsx` with role-aware copy/links in `components/shell/notifications-menu.tsx`
  - Added **`Open Roles | Applied Jobs`** tabs (`?tab=applied`) in `components/jobs/job-discovery-view.tsx` and synced real job titles/clients in `components/portal/portal-view.tsx`
  - Follow-up audit fixes: switched all post-mutation `refreshLiveData()` calls to `{ silent: true }` (zero refresh flashes across stage moves, job/candidate creation, shortlists, interviews, resume uploads, profile edits), added persistent candidate notifications + job-named toasts on `scheduleInterview` / `cancelInterview` (`insertNotificationLive`), skipped recruiter-only `confirmResumeLive` for candidate profile saves, hid `<RoleSwitcher />` for real signed-in live candidates, gated `/jobs` `"Open pipeline"` link on `liveIsRecruiter`, and cleaned stale `"in memory"` / `"Open Mandates"` copy in `candidate-profile-view.tsx` and `sidebar.tsx`

## 30 Dec 2026 — Phase 15 (Strict Candidate RBAC Route & Nav Lockdown)
**Done when:** Signed-in live candidates cannot access or glimpse any recruiter-only route (`/`, `/dashboard`, `/candidates`, `/candidates/[id]`, `/jobs/[id]`, `/admin`), navigation surfaces (`topbar`, `sidebar`, `help-fab`) show only candidate-accessible features, and lint/tests/types/both builds pass.

- **Done:**
  - Added `components/auth/recruiter-guard.tsx` (`<RecruiterGuard>`): blocks recruiter routes while loading (`Checking workspace access...`) and immediately redirects signed-in live candidates (`!liveIsRecruiter`) to `/portal/`
  - Wrapped all 6 recruiter routes: `app/page.tsx`, `app/dashboard/page.tsx`, `app/candidates/page.tsx`, `app/candidates/[id]/page.tsx`, `app/jobs/[id]/page.tsx`, and `app/admin/page.tsx`
  - Locked `components/shell/topbar.tsx`, `components/shell/sidebar.tsx`, and `components/shell/help-fab.tsx` strictly to `Browse Jobs`, `Applied Jobs`, `Portal`, and candidate notifications/help (zero recruiter links, quick search, or `Admin & Privacy` link)
  - Fixed stale `"sample dataset"` fallback in `components/candidate/candidate-profile-view.tsx`

## 31 Dec 2026 — Live Render Verification, Dependency Audit Fix & Smoke Check Hardening
**Done when:** Live Render deployment verified (routes, HTTP security headers, `/api/v1/jobs/`), production `postcss` advisories resolved with zero vulnerabilities, and lint/types/tests/both builds pass.

- **Done:**
  - Verified `pnpm audit --prod` advisories (4 findings: 2 high, 2 moderate, all `.>next>postcss <= 8.5.22`, patched in `>= 8.5.23`)
  - Added [`pnpm-workspace.yaml`](./pnpm-workspace.yaml) overriding `next>postcss` to `^8.5.35` (and `allowBuilds: { esbuild: true }` for pnpm v10.26+/v12; note Next.js 15 latest `15.5.31` still pins `postcss@8.4.31`) and updated `pnpm-lock.yaml` — `pnpm audit --prod` now reports **No known vulnerabilities found**
  - Enhanced [`scripts/smoke-check.mjs`](./scripts/smoke-check.mjs) to include `/portal/login/` and an optional `--stage-b` mode checking HTTP security headers (`x-powered-by` absent, `x-content-type-options`, `x-frame-options`, `referrer-policy`, `strict-transport-security`, `content-security-policy`) and `GET /api/v1/jobs/` (`{ items: [] }`, zero non-open jobs)
  - Verified live on `https://recruitment-platform-rapl.onrender.com`: **8/8 routes HTTP 200**, **6/6 security header checks passed**, and **`/api/v1/jobs/` returned 5 open jobs (0 non-open)**
  - Verified locally: `pnpm run lint` (0 errors/warnings), `pnpm exec tsc --noEmit` (0 errors), `pnpm test` (**12/12 files, 58/58 tests**), Stage B server build (**55/55 static pages + 10 API routes**), and Stage A static export (**48/48 static pages**)
  - Committed and pushed as `69c84f1` (`main`)
- **Playwright E2E Suite Added (Stage A):**
  - Installed `@playwright/test` (`1.66.1`) and ignored `/test-results/`, `/playwright-report/`, `/blob-report/` in `.gitignore`
  - Added zero-dependency static server [`scripts/serve-out.mjs`](./scripts/serve-out.mjs), [`scripts/run-e2e.mjs`](./scripts/run-e2e.mjs) (direct Node spawn/teardown avoiding Windows Playwright `webServer` hang), and [`playwright.config.ts`](./playwright.config.ts) (auto-uses system Chrome locally on Windows; bundled Chromium in CI)
  - Added [`tests/e2e/core-flows.spec.ts`](./tests/e2e/core-flows.spec.ts) covering 6 Stage A flows: dashboard → pipeline navigation, blocked/valid stage transitions (`Neha Jose`), client shortlist view toggle + submit, candidate portal consent/file-validation/profile save, `/jobs` + `/candidates` + `/admin` deletion request queue, and mobile (`390×844`) zero horizontal overflow — **6/6 passed (8.4s, exit 0)**
  - Added `test:e2e` script in `package.json` and wired Playwright Chromium E2E into [`.github/workflows/ci.yml`](./.github/workflows/ci.yml)
- **Still pending (manual / stakeholder):**
  - Enable **Leaked Password Protection** (confirmed disabled via Supabase security advisor) and **MFA (TOTP)** for `admin`/`lead` recruiters in Supabase Auth
  - Configure optional Render env vars (`RESEND_API_KEY`, `SMTP_FROM`, `SHORTLIST_ALERT_EMAIL`, `LLM_API_KEY`)
  - `k6` baseline run (`tests/load/baseline.k6.js`), monthly Supabase backup/restore drill, and stakeholder sign-off items in `docs/stage-b-scope.md` / `docs/prd.md`

## 31 Dec 2026 — Phase 16 (Stage B Gap Closure: `interviews`, `outbox_events`, `/api/v1` Completion & OpenAPI Sync)
**Done when:** Existing `0004` tables (`public.interviews`, `public.outbox_events`) wired end-to-end with zero new migrations, `/admin` renders outbox status & retry controls, missing `/api/v1` route templates added, `docs/openapi.yaml` synced, and lint/types/unit/both builds/E2E pass.

- **Done:**
  - Added pure helpers [`lib/rules/outbox.ts`](./lib/rules/outbox.ts) (`buildOutboxEventInput`, `summarizeOutboxStatuses`, `canRetryOutboxEvent`, `formatInterviewModeLabel`)
  - Wired `public.interviews` end-to-end in [`lib/data/supabase/live-db.ts`](./lib/data/supabase/live-db.ts) (`fetchInterviewsForApplicationLive`, `createInterviewRecordLive`, `cancelActiveInterviewsLive`), [`lib/store/demo-store.tsx`](./lib/store/demo-store.tsx) (optional interview details param + live insert/cancel), and [`components/candidate/candidate-profile-view.tsx`](./components/candidate/candidate-profile-view.tsx) (compact interview records list with status/mode/duration/join link)
  - Wired `public.outbox_events` end-to-end (`fetchOutboxEventsLive`, `enqueueOutboxEventLive`, `retryOutboxEventLive`), emitting idempotent events best-effort on `interview.scheduled`, `interview.cancelled`, `shortlist.created`, `resume.uploaded`, and `privacy.deletion_requested`
  - Upgraded [`components/admin/admin-view.tsx`](./components/admin/admin-view.tsx) with a **Transactional outbox queue** card (status summary counts, attempt counts, `last_error`, and **Retry** action for `dead_letter` events)
  - Completed `/api/v1` route templates: added `GET` to [`templates/stage-b-api/v1/interviews/route.ts`](./templates/stage-b-api/v1/interviews/route.ts) (+ `applications.interview_at` & outbox sync on `POST`), and added [`jobs/[id]/route.ts`](./templates/stage-b-api/v1/jobs/[id]/route.ts), [`applications/me/route.ts`](./templates/stage-b-api/v1/applications/me/route.ts), and tenant-checked [`organisations/[id]/candidates/route.ts`](./templates/stage-b-api/v1/organisations/[id]/candidates/route.ts)
  - Synced [`docs/openapi.yaml`](./docs/openapi.yaml) (`x-status: template-exists` on all implemented endpoints + `GET /interviews`) and [`docs/stage-b-activation.md`](./docs/stage-b-activation.md)
  - Added [`tests/phase16-stage-b-gaps.test.ts`](./tests/phase16-stage-b-gaps.test.ts) (6 tests) and asserted `privacy.deletion_requested` in [`tests/e2e/core-flows.spec.ts`](./tests/e2e/core-flows.spec.ts)
  - **Verified (local, uncommitted — held for user review before deploy):** `pnpm run lint` (0 errors/warnings), `pnpm exec tsc --noEmit` (0 errors), `pnpm test` (**13/13 files, 64/64 tests**), Stage B server build (**56/56 static pages + 13 API routes**), Stage A static export (**48/48 static pages**), and `pnpm run test:e2e` (**6/6 passed in 11.5s**)

## 31 Dec 2026 — Phase 17 (P1 Reports & Hiring Analytics Module `/reports`)
**Done when:** Recruiter-guarded `/reports` view live in both Stage A mock and Stage B live modes with zero DB migrations, formula-safe audited CSV export, nav wiring, unit tests, and full CI/E2E checks green.

- **Done:**
  - Added pure analytics rules [`lib/rules/analytics.ts`](./lib/rules/analytics.ts) (`computeFunnelMetrics`, `computeAverageDaysInStage`, `computeRecruiterMetrics`, `computeJobFillProgress`, `buildAnalyticsCsv` reusing `escapeCsvCell`)
  - Built [`components/reports/reports-view.tsx`](./components/reports/reports-view.tsx) & [`app/reports/page.tsx`](./app/reports/page.tsx) wrapped in `<RecruiterGuard>`: mandate filter, 4 KPI cards, cumulative pipeline funnel & step conversion bars, average days in stage with bottleneck badge, recruiter performance table, mandate fill progress table linking to `/jobs/[id]`, and audited **Export CSV** (`analytics.export_csv` in `audit_logs`)
  - Added recruiter-only `Reports` links in [`components/shell/topbar.tsx`](./components/shell/topbar.tsx) and [`components/shell/sidebar.tsx`](./components/shell/sidebar.tsx), plus `/reports/` in [`scripts/smoke-check.mjs`](./scripts/smoke-check.mjs)
  - Added [`tests/phase17-analytics.test.ts`](./tests/phase17-analytics.test.ts) (5 tests) and extended [`tests/e2e/core-flows.spec.ts`](./tests/e2e/core-flows.spec.ts) to test `/reports/` rendering and mandate filtering
  - **Verified (local, uncommitted — held for user review before deploy):** `pnpm run lint` (0 errors/warnings), `pnpm exec tsc --noEmit` (0 errors), `pnpm test` (**14/14 files, 69/69 tests**), Stage B server build (**57/57 static pages + 13 API routes**), Stage A static export (**49/49 static pages**), and `pnpm run test:e2e` (**6/6 passed in 7.9s**)

## 31 Dec 2026 — Phase 17.1 (Post-Review Severity Fixes)
- **High:**
  - Gated `resume.uploaded` outbox enqueueing on `Boolean(liveMeta.currentRecruiterId)` in `lib/store/demo-store.tsx` (prevents guaranteed RLS `42501` error on candidate uploads)
  - Applied & verified [`supabase/migrations/0010_harden_cross_tenant_rls_and_job_slug.sql`](./supabase/migrations/0010_harden_cross_tenant_rls_and_job_slug.sql) on `duetwiflvuanturnegxt` (`harden_cross_tenant_rls_and_job_slug`): tightens cross-tenant `EXISTS` checks on `interviews_recruiter_insert`, `interviews_recruiter_update`, and `deletion_requests_insert`, and adds `get_open_job_by_slug(p_slug)` — passed **7/7** 2-agency negative/positive RLS checks (`BEGIN ... ROLLBACK`), `get_open_job_by_slug` returned the open job and `null` for closed/missing slugs, and security advisor clean except intentional `SECURITY DEFINER` RPCs + manual `auth_leaked_password_protection`
  - Switched [`templates/stage-b-api/v1/jobs/[id]/applications/route.ts`](./templates/stage-b-api/v1/jobs/%5Bid%5D/applications/route.ts) to call `applyToOpenJobRpcLive` (enforces `joined_count < openings`, `resume_id` ownership, stage history, and notifications)
- **Medium:**
  - Cancelled prior active `scheduled` rows before inserting new rows on reschedule (`demo-store.tsx`), used interview row `id` for `idempotency_key` (`demo-store.tsx` + `interviews/route.ts`), switched `addNote` refresh to `{ silent: true }`
  - Replaced hardcoded past interview date `"2026-12-30"` with dynamic tomorrow IST date in `components/candidate/candidate-profile-view.tsx`
  - Added `getOpenJobBySlugRemote()` in `lib/data/supabase/index.ts` (uses `0010` RPC with `PGRST202`/404 fallback) and wired it into `templates/stage-b-api/v1/jobs/[id]/route.ts`
  - Replaced silent `Promise.all` / empty `.catch(() => {})` failures with `Promise.allSettled` + inline banner (`admin-view.tsx`), warning toasts (`demo-store.tsx` / `admin-view.tsx`), and structured `logEvent("warn", ...)` (`interviews/route.ts`)
- **Low / Polish:**
  - Fixed literal backticks in `admin-view.tsx` (`<code>outbox_events</code>`), stored `{ hasReason }` instead of free-text `reason` in `outbox_events.payload`, excluded exited stages from active `interviewsCount` (`lib/rules/analytics.ts` + `reports-view.tsx` copy), and added `Reports →` link in `components/shell/help-fab.tsx`
- **Verified (local, uncommitted):** `pnpm run lint` (0 errors/warnings), `pnpm exec tsc --noEmit` (0 errors), `pnpm test` (**14/14 files, 69/69 tests**), Stage B build (**57/57 + 13 API routes**), Stage A export (**49/49**), and `pnpm run test:e2e` (**6/6 passed in 8.3s**)

## 31 Dec 2026 — Phase 18 (Repo Hygiene, Docs Sync & RLS Checklist Upgrade)
- **Done (held locally — not pushed/deployed):**
  - Migrated `pnpm run lint` from deprecated `next lint` to direct ESLint CLI via [`scripts/run-lint.mjs`](./scripts/run-lint.mjs) + [`.eslintignore`](./.eslintignore) (`--max-warnings=0`, zero extra deps; note `ESLintRCWarning` remains until Next.js 16 ships native flat config in `eslint-config-next`)
  - Updated [`docs/stage-b-activation.md`](./docs/stage-b-activation.md) to list all migrations (`0001`–`0010`), `get_open_job_by_slug` / `apply_to_open_job` API behavior, Resend env vars, and `0011` example numbering
  - Updated [`docs/runbook.md`](./docs/runbook.md) to mark **Leaked Password Protection** deferred to Supabase **Pro plan+** (confirmed blocked on Free plan via dashboard toast; app uses passwordless Google OAuth + Magic Link), add `pnpm run test:e2e` & `--stage-b` smoke-check flag, and update migration range to `0001`–`0010`
  - Upgraded [`supabase/tests/rls_checklist.sql`](./supabase/tests/rls_checklist.sql) to verify **18/18** RLS tables, **3/3** append-only triggers, `0007` revoked `anon` table grants (catching stale `SELECT COUNT(*)` expectations on `candidates`..`pipeline_stages`), `0010` cross-tenant `interviews` / `deletion_requests` FK checks, and candidate `outbox_events` insert block — **passed live on `duetwiflvuanturnegxt` (`FULL_RLS_CHECKLIST_PASSED`, `BEGIN ... ROLLBACK`)**
  - **Verified locally:** `pnpm run lint` (exit 0, `--max-warnings=0`), `pnpm exec tsc --noEmit` (exit 0), `pnpm test` (**14/14 files, 69/69 tests**)

## 31 Dec 2026 — Phase 19 (Outbox Event Processor, Email URL Fix & Audit Warning Hygiene)
- **Done (held locally — not pushed/deployed):**
  - Added `resolveAppUrl()` in [`lib/services/email.ts`](./lib/services/email.ts) and updated both shortlist decision routes ([`v1/shortlists/[token]/decisions/route.ts`](./templates/stage-b-api/v1/shortlists/%5Btoken%5D/decisions/route.ts), [`shortlists/decisions/route.ts`](./templates/stage-b-api/shortlists/decisions/route.ts)) to emit absolute clickable links from server-controlled `APP_BASE_URL`
  - Added warning toast on failed `analytics.export_csv` audit logging in [`components/reports/reports-view.tsx`](./components/reports/reports-view.tsx) and switched `ensureCandidateSelfProfile` refresh to `{ silent: true }` in [`lib/store/demo-store.tsx`](./lib/store/demo-store.tsx)
  - Built server-only [`lib/services/outbox-processor.ts`](./lib/services/outbox-processor.ts) (constant-time `verifyOutboxSecret`, HTML-escaped metadata-only `buildOutboxAlertEmail`, optimistic claim preventing concurrent double-processing, redacted error retry, and `dead_letter` transition at `max_attempts`) + secret-gated [`POST /api/v1/internal/outbox/process`](./templates/stage-b-api/v1/internal/outbox/process/route.ts) (`503` when secret unset, `401` on mismatch)
  - Documented `OUTBOX_PROCESSOR_SECRET` in [`.env.example`](./.env.example) and [`docs/stage-b-activation.md`](./docs/stage-b-activation.md)
  - Added [`tests/phase19-outbox-processor.test.ts`](./tests/phase19-outbox-processor.test.ts) (8 tests)
  - **Verified locally (uncommitted):** `pnpm run lint` (exit 0), `pnpm exec tsc --noEmit` (exit 0), `pnpm test` (**15/15 files, 77/77 tests**), Stage B build (**58/58 static pages + 14 API routes**), Stage A export (**49/49 static pages**), and `pnpm run test:e2e` (**6/6 passed in 7.0s**)
  - Committed & pushed as `206ae67` (`main`), deployed on Render (`https://recruitment-platform-rapl.onrender.com`): **23/23** live HTTP/header/API checks passed (`9/9` routes HTTP 200, `6/6` security headers, `get_open_job_by_slug` live, closed `job-nursing-de` → `404`, outbox processor → `503` fail-closed while secret unset), plus live authenticated recruiter browser walkthrough passed (`0` console/network errors, `analytics.export_csv` persisted in `audit_logs`, interview default date `2027-01-01` IST)

## 31 Dec 2026 — Phase 19.1 (Live Walkthrough UI Polish Fixes)
- **Done (held locally — not pushed/deployed):**
  - Centered native `<select>` text vertically via base rule in [`app/globals.css`](./app/globals.css) and matched `/reports/` filter height (`h-8`) to `Export CSV` in [`components/reports/reports-view.tsx`](./components/reports/reports-view.tsx)
  - Displayed muted `"Not provided"` fallback when `candidate.phone` is empty in [`components/candidate/candidate-profile-view.tsx`](./components/candidate/candidate-profile-view.tsx)
  - Replaced stale `"Resume not uploaded yet."` placeholder summary on upload in [`lib/store/demo-store.tsx`](./lib/store/demo-store.tsx) and at render time when `storagePath` exists in [`components/candidate/candidate-profile-view.tsx`](./components/candidate/candidate-profile-view.tsx)
  - Kept [`components/shell/help-fab.tsx`](./components/shell/help-fab.tsx) as a compact corner icon button below `lg` (`1024px`) so narrow viewports (`679px`) stay clear of card action buttons
  - **Verified locally (uncommitted):** `pnpm run lint` (exit 0), `pnpm exec tsc --noEmit` (exit 0), `pnpm test` (**15/15 files, 77/77 tests**), Stage B build (**58/58 + 14 API routes**), Stage A export (**49/49**), and `pnpm run test:e2e` (**6/6 passed in 6.5s**)
  - Committed & pushed as `033ad95` (`main`)

## 31 Dec 2026 — Notifications Clear All (`0011`), Reusable Select Overlay & Live Demo Seed
- **Done & deployed (`main` at `e135756`):**
  - `5247fb6`: initial native `<select>` vertical centering and custom chevron styling (superseded by `e135756` because the embedded webview ignored `appearance: none`)
  - `c2a1b79`: added **Clear all** button (`notifications-menu.tsx`), `sbDelete` / `clearNotificationsLive` (`live-db.ts`), optimistic clear + rollback (`demo-store.tsx`), E2E check, and applied/verified migration [`supabase/migrations/0011_candidate_notifications_delete.sql`](./supabase/migrations/0011_candidate_notifications_delete.sql) on `duetwiflvuanturnegxt`
  - `e135756`: added reusable [`components/ui/select.tsx`](./components/ui/select.tsx) (`opacity-0` native `<select>` over styled pill + single Lucide `ChevronDown`) and migrated all 12 `<select>` controls across 8 components
  - Seeded fictional `@demo-seed.test` / `demo-seed:` batch on `duetwiflvuanturnegxt` (14 candidates, 14 applications across all 9 stages with `stage_history`, 3 scheduled `interviews`, 4 `outbox_events`: `pending`, `processing`, `completed`, `dead_letter`)
  - Verified live on `https://recruitment-platform-rapl.onrender.com`: **16/16** smoke checks, authenticated walkthrough across `/reports/` (**29** apps, **3** scheduled interviews, **86%** Offer → Join, **12/25** filled, `504`B CSV export), `/admin/` (4 outbox rows), `/jobs/` (5 open roles), `/jobs/job-java-dev/` (`h-6` stage selectors), and candidate profiles (`Ananya Deshmukh` & `Deepak`) — `0` console/network errors

## 31 Dec 2026 — Phase 20 (Supabase `refresh_token` Auto-Renewal & Unuploaded Resume Polish)
- **Done (held locally — not committed/pushed/deployed):**
  - Built zero-dependency Supabase session & refresh manager in [`lib/data/supabase/auth.ts`](./lib/data/supabase/auth.ts): `parseSupabaseAuthHash`, `decodeJwtExpirySeconds`, `storeLiveSession`, `getStoredLiveSession`, `clearLiveSession`, `isTokenExpiringSoon`, `getNextRefreshDelayMs`, `isExpiredAuthError`, `refreshSupabaseSession`, and single-flight `ensureFreshAccessToken` (deduplicates concurrent calls, handles cross-tab rotation races, preserves tokens on transient `5xx` outages, clears on permanent `400`/`401`/`403`)
  - Saved `refresh_token` & `expires_at` in [`app/auth/callback/page.tsx`](./app/auth/callback/page.tsx) and hash fallback in [`lib/store/demo-store.tsx`](./lib/store/demo-store.tsx); added proactive expiry timer + `visibilitychange` refresh, single forced-refresh retry on expired-JWT errors, and `ensureFreshAccessToken()` across all store actions and 6 live views (`admin-view`, `candidate-directory-view`, `candidate-profile-view`, `predictive-search`, `dashboard-view`, `reports-view`)
  - Stopped fabricating `new Date().toISOString()` for missing `parsed_resumes` rows in [`lib/data/supabase/live-db.ts`](./lib/data/supabase/live-db.ts) and hid `• uploaded <date>`, `AI-extracted — confirm`, and `Confirm details` in [`components/candidate/candidate-profile-view.tsx`](./components/candidate/candidate-profile-view.tsx) when no resume is uploaded (shows `Awaiting upload` badge instead)
  - Added [`tests/phase20-auth-refresh.test.ts`](./tests/phase20-auth-refresh.test.ts) (10 tests)
  - **Verified locally (uncommitted):** `pnpm run lint` (exit 0), `pnpm exec tsc --noEmit` (exit 0), `pnpm test` (**16/16 files, 87/87 tests**), Stage B build (**58/58 static pages + 14 API routes**), Stage A export (**49/49 static pages**), and `pnpm run test:e2e` (**6/6 passed in 16.0s**)
  - Committed, pushed, and deployed as `9b72d0d` (`main`): **16/16** smoke checks passed, live Ananya Deshmukh card verified (`Awaiting upload` badge, `No resume uploaded`, no `Confirm details` button), `/reports/` HTTP 200 with `29` apps, `0` console/network errors; full multi-device audit (`1440×900`, `768×1024`, `390×844`) passed with `0` horizontal overflows

## 31 Dec 2026 — Phase 21 (Public Jobs TTL Cache & Parallel / Scoped Live Hydration)
- **Done (held locally — not committed/pushed/deployed):**
  - Added bounded short-TTL in-process cache [`lib/server/public-jobs-cache.ts`](./lib/server/public-jobs-cache.ts) (`15s` open jobs, `5s` 404, max `64` entries, never caches `5xx`) + `apiCachedJson()` in [`lib/server/http.ts`](./lib/server/http.ts) (`X-Cache: HIT|MISS`, `Cache-Control: public, max-age=15, s-maxage=30, stale-while-revalidate=60` on `200`, `max-age=5, s-maxage=10` on `404`)
  - Wired cache into [`templates/stage-b-api/v1/jobs/route.ts`](./templates/stage-b-api/v1/jobs/route.ts) and [`templates/stage-b-api/v1/jobs/[id]/route.ts`](./templates/stage-b-api/v1/jobs/%5Bid%5D/route.ts); added `invalidatePublicJobsCache()` on `joined` transitions in [`templates/stage-b-api/v1/applications/[id]/status/route.ts`](./templates/stage-b-api/v1/applications/%5Bid%5D/status/route.ts)
  - Parallelized `getAuthenticatedUser()` with PostgREST fetches in [`lib/data/supabase/live-db.ts`](./lib/data/supabase/live-db.ts) (removing 1 serial roundtrip per hard load/refresh) and dropped unnecessary `Content-Type: application/json` from bodiless `GET`/`DELETE` requests
  - Added non-security UX hint `ra_sb_role_hint` in [`lib/data/supabase/auth.ts`](./lib/data/supabase/auth.ts) (set in [`app/auth/callback/page.tsx`](./app/auth/callback/page.tsx) & [`lib/store/demo-store.tsx`](./lib/store/demo-store.tsx), cleared on `clearLiveSession()`): candidate loads skip 6 recruiter-only tables (+ 6 CORS preflights) while keeping an automatic fallback if a cached hint is stale and the user is actually a recruiter
  - Added [`tests/phase21-performance.test.ts`](./tests/phase21-performance.test.ts) (6 tests)
  - **Verified locally (uncommitted):** `pnpm run lint` (exit 0), `pnpm exec tsc --noEmit` (exit 0), `pnpm test` (**17/17 files, 93/93 tests**), Stage B build (**58/58 static pages + 14 API routes**), Stage A export (**49/49 static pages**), and `pnpm run test:e2e` (**6/6 passed in 14.1s**)
  - Committed, pushed, and deployed as `9c50d66` (`main`): **16/16** smoke checks passed; live `/api/v1/jobs/` TTFB dropped `1,400–1,609 ms → 451 ms` (`x-cache=HIT`), `/api/v1/jobs/job-java-dev/` `1,603 → 306 ms` (**5.2×**), `/api/v1/jobs/job-nursing-de/` `404` `1,399 → 266 ms` (**5.3×**); private `/api/v1/applications/me/` remained `no-store`; Supabase Auth TOTP MFA capability enabled (enforcement UI / `aal2` check deferred post-pilot)

## 31 Dec 2026 — High-Volume Stress Test & Phase 22 Fixes
- **Stress dataset seeded on `duetwiflvuanturnegxt` (`15 MB` total DB size):** `20` jobs (`19` open), `625` candidates (`@stress-seed.test`), `829` applications, `2,910` `stage_history` rows, `203` notes, `75` scheduled interviews, `49` `outbox_events` (`stress-seed:`)
- **Live stress test results (`0` console errors, `0` HTTP `>= 400`, `70/70` concurrent HTTP OK):**
  - Caught PostgREST `1,000`-row silent truncation on `stage_history` (`0-999/*` of `2,910` rows)
  - Caught cold-cache stampede on `/api/v1/jobs/*` (`10` concurrent requests → `8–10` misses, `p95 = 2,390 ms`)
  - Caught `/dashboard/` banner miscount (`"625 parsed resumes awaiting human confirmation"` with only `1` uploaded resume)
  - Logged for follow-up (deferred): `get_job_dashboard_page` `matchedDbCount` `O(jobs × candidates × skills)` `ILIKE` scan (`58.8 ms` / `1,431` buffers at `625` candidates), `/admin/` `Select candidate` `625`-option DOM size, and `list_open_jobs` `1,220` buffer hits
  - Verified optimistic-lock conflict handling and `stage_history` immutability (`PASSED` in `BEGIN ... ROLLBACK`)
- **Phase 22 fixes done (held locally — not committed/pushed/deployed):**
  - Added `sbGetAll()` HTTP `Range` pagination helper (`pageSize = 1000`, `maxPages = 20`) with deterministic `,id.desc` tie-breakers in [`lib/data/supabase/live-db.ts`](./lib/data/supabase/live-db.ts) for `candidates`, `parsed_resumes`, `applications`, `stage_history`, `notes`, `shortlists`, and `shortlist_items`
  - Added single-flight promise coalescing + invalidation epoch in [`lib/server/public-jobs-cache.ts`](./lib/server/public-jobs-cache.ts) and wired into [`templates/stage-b-api/v1/jobs/route.ts`](./templates/stage-b-api/v1/jobs/route.ts) and [`templates/stage-b-api/v1/jobs/[id]/route.ts`](./templates/stage-b-api/v1/jobs/%5Bid%5D/route.ts)
  - Added shared `hasUploadedResume()` helper in [`lib/utils.ts`](./lib/utils.ts), fixed `/dashboard/` unconfirmed-resumes counter in [`components/dashboard/dashboard-view.tsx`](./components/dashboard/dashboard-view.tsx), and reused it in [`components/candidate/candidate-profile-view.tsx`](./components/candidate/candidate-profile-view.tsx)
  - Added [`tests/phase22-stress-fixes.test.ts`](./tests/phase22-stress-fixes.test.ts) (5 tests)
  - **Verified locally (uncommitted):** `pnpm run lint` (exit 0), `pnpm exec tsc --noEmit` (exit 0), `pnpm test` (**18/18 files, 98/98 tests**), Stage B build (**58/58 static pages + 14 API routes**), Stage A export (**49/49 static pages**), and `pnpm run test:e2e` (**6/6 passed in 13.4s**)
