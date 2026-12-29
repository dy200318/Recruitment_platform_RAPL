# System Design Document (SDD) — Recruitment Platform

> **Status:** Working draft v1.0 (29 Dec 2026) — reconciles the *Product Development Blueprint (16 Dec 2026)* with the implemented Next.js 15 + Supabase modular monolith (`fc3cc88`).
> **Companion docs:** [PRD](./prd.md) • [OpenAPI Spec](./openapi.yaml) • [Stage B Scope](./stage-b-scope.md) • [Stage B Activation](./stage-b-activation.md)

## 1. Architecture Strategy (Blueprint pp. 01, 04–05)

**Decision: Modular Monolith First.** One deployable Next.js 15 application with explicit internal module boundaries backed by Supabase (PostgreSQL + Auth + private Storage). Extract independent services (search, resume parsing workers, notifications) *only* when measured traffic, SLO breaches, compliance, or team ownership requires it.

```text
Browser / Mobile (Candidate Portal • Recruiter ATS • Client Shortlist • Admin later)
  └─► Next.js 15 App Router (Render Web Service in Stage B; Static Site in Stage A)
        ├─► app/* & components/*          (UI screens, dual-mode DemoStore)
        ├─► lib/rules/*                   (Pure domain guards: stages, privacy, upload)
        ├─► lib/server/handlers.ts        (Server-side orchestration & error mapping)
        ├─► lib/services/*                (Email builder, resume parser adapter)
        └─► lib/data/{mock,supabase}/*    (Single data-layer boundary)
              └─► Supabase (ap-south-1): Postgres + RLS | Auth (OIDC/OTP) | Storage (private `resumes`)
```

### Technology Mapping: Implemented vs. Reference Blueprint (p. 05)

| Layer | Current Implementation (Pilot) | Blueprint Reference (Scale) | Trigger to Upgrade |
| --- | --- | --- | --- |
| Frontend | Next.js 15 / React 19 / TypeScript / Tailwind | Next.js / TypeScript / Tailwind | Already aligned |
| Backend / API | Next.js Route Handlers (`templates/stage-b-api/` → `app/api/v1/`) + `lib/server/` | NestJS / TypeScript | Team > 4–6 backend devs or independent API lifecycle |
| Database | Supabase PostgreSQL 15+ + SQL migrations (`supabase/migrations/`) | PostgreSQL + Prisma/TypeORM | Add replicas/pooling when DB CPU > 65% sustained |
| Cache | None (client state + HTTP `no-store`) | Redis | Repeated hot reads / rate limiting / session caching needed |
| Search | Client filter (pilot); Postgres FTS + GIN indexes (Phase 3) | OpenSearch | > 100k indexed profiles or complex facet latency > 500 ms p95 |
| Files | Supabase Storage private `resumes` bucket (signed URLs, 5 MB limit) | Amazon S3 (private + quarantine) | Malware scanning pipeline / > 100 GB objects |
| Async / Queues | Inline RPC + fire-and-forget sync (pilot); `outbox_events` (Phase 3) | SQS (Kafka only if justified) | Email/parse latency or retry reliability requirements |
| AI Parsing | OpenAI-compatible JSON adapter (`lib/services/resume-parser.ts`) + heuristic fallback | Python / FastAPI workers | High-volume OCR/PDF extraction or embedding pipelines |
| Identity | Supabase Auth (Google OAuth + email magic link) | OIDC + recruiter MFA + enterprise SSO | Enterprise SSO / SAML customer requirement |
| CI/CD & Tests | Vitest (unit) + `tsc` + `next build`; GitHub Actions CI in Phase 2 | GitHub Actions, Jest/Vitest, Playwright, k6 | Roll out incrementally Phases 2–4 |

## 2. Database Design & Target ERD Diff (Blueprint p. 06)

Current schema: [`0001_init.sql`](../supabase/migrations/0001_init.sql) + [`0002_fk_indexes.sql`](../supabase/migrations/0002_fk_indexes.sql).

| Blueprint Entity (p. 06) | Current Table in Repo | Alignment / Planned Change |
| --- | --- | --- |
| `users` | `auth.users` (Supabase managed) | Aligned |
| `organisations` | `public.agencies` | Aligned for pilot; add `region`, `verification_status` when multi-org opens |
| `organisation_members` | `public.recruiters` | Aligned (`role` check: `admin`, `lead`, `recruiter`; `active` flag) |
| `candidate_profiles` | `public.candidates` (`agency_id` scoped) | **ADR-001:** Agency-scoped for pilot; evolve to platform-wide profiles later |
| `resumes` | `public.parsed_resumes` | Aligned (`storage_path`, MIME/size checks, `confirmed`); add immutable `resume_id` FK on `applications` in Phase 3 |
| `jobs` | `public.jobs` | Aligned (`slug`, `openings`, `status`, `client_id`) |
| `applications` | `public.applications` | Aligned (`UNIQUE (job_id, candidate_id)`, `version` optimistic lock, FK to `pipeline_stages`) |
| Stage workflow | `public.pipeline_stages` + `public.stage_history` | Exceeds baseline — `TEXT` FK allows adding stages without ENUM migration; append-only trigger |
| Client review | `public.shortlists` + `public.shortlist_items` | Token-gated SECURITY DEFINER RPCs expose permitted fields only |
| `consent` | `public.consent_records` | Aligned (append-only trigger, `consent_version`) |
| `interviews`, `outbox_events`, `audit_logs`, `deletion_requests`, `feedback`, `messages`, `geography`, `subscriptions` | Not yet created | **Phase 3:** add `interviews`, `outbox_events`, `audit_logs`, `deletion_requests`. **P1/P2:** `messages`, `subscriptions`, `geography` |

### Key Architecture Decision Records (ADRs)

- **ADR-001 (Tenancy — Option A Pilot Default):** Keep `candidates.agency_id` for the Right Advisors single-agency pilot so RLS stays simple and zero unconsented cross-tenant visibility is possible. To evolve to the Blueprint's open multi-org marketplace (p. 07), introduce `candidate_profiles (user_id, visibility, home_region)` plus an explicit `agency_candidate_links` / `applications` consent bridge rather than rewriting existing agency pipelines.
- **ADR-002 (Flexible Stages as Table Rows):** `pipeline_stages` uses `TEXT` keys instead of a Postgres `ENUM`, allowing *Language Test*, *Documents*, or *Visa* to be added via backward-compatible migrations.
- **ADR-003 (Zero-Trust Client Shortlist Links):** Direct `anon` access to `candidates`, `notes`, `applications`, and `shortlists` is blocked by RLS. External hiring managers interact exclusively through `get_public_shortlist(token)` and `submit_shortlist_decisions(token, jsonb)`.

## 3. Multi-Tenancy, Security & Privacy (Blueprint pp. 07, 12)

- **Isolation model:** **Pool** model today (`agency_id` derived from `current_agency_id()` via `auth.uid()`, never from client input alone). Bridge/Silo models deferred to enterprise contracts.
- **Storage access:** Private `resumes` bucket (`public = false`, 5 MB limit, PDF/DOCX MIME whitelist). Object path `<agencyId>/<candidateId>/<timestamp>-<safeFileName>` enforced by `buildSafeResumeStoragePath()` and Storage RLS folder predicates. Downloads use short-lived signed URLs (300 s TTL).
- **AppSec controls status (from Supabase Advisors, 29 Dec 2026):**
  - `RLS` enabled on all 14 `public` tables; append-only triggers on `stage_history` and `consent_records`.
  - **Action (Phase 2):** Enable **Leaked Password Protection** in Supabase Auth.
  - **Action (Phase 2):** Consolidate 6 `multiple_permissive_policies` warnings (`applications`, `candidates`, `consent_records`, `parsed_resumes`) into single policies per role/action.
  - **Action (Phase 2):** Expand `supabase/tests/rls_checklist.sql` into a 2-agency negative cross-tenant isolation suite.
  - **Note:** `anon`/`authenticated` `SECURITY DEFINER` warnings correspond to the intentional RPCs (`get_public_shortlist`, `submit_shortlist_decisions`, `move_application_stage`, `current_agency_id`, `current_recruiter`), all pinned to `search_path = public` with explicit `REVOKE`/`GRANT` rules.
- **AI Governance (Blueprint p. 12):** All parsed resume outputs force `confirmed: false` (`normalizeParsedResume`). No automated candidate rejection exists. Only resume text is sent to an optional LLM endpoint (`LLM_API_KEY`); falls back cleanly to deterministic `parseResumeHeuristic()` when unset.
- **Compliance Gate:** Target jurisdictions (**provisional: India DPDP Act 2023 + EU/Germany GDPR**), lawful bases, retention periods, and incident response procedures require legal confirmation before public launch.

## 4. Regional & Capacity Strategy (Blueprint pp. 03, 08–09)

- **Deployment:** Single region (`ap-south-1` Mumbai on Supabase + Render Web Service) today. Introduce physical regional cells (e.g., Frankfurt EU, Virginia NA) *only* when validated latency, residency regulation, or traffic warrants it.
- **Capacity ladder (hypotheses, unbenchmarked):**
  - Pilot (current): < 1k candidates, single Supabase instance + Render web service.
  - Launch: 100k candidates / 1k orgs / 200 peak RPS / 99.9%.
  - Growth: 1M candidates / 10k orgs / 2,000 peak RPS / multi-region.
  - Maturity: 10M candidates / 100k orgs / 20,000 peak RPS (test 40k RPS headroom) / regional cells / 99.95%.
- **Database scaling sequence:** Indexes & connection pooling → query optimization & caching → read replicas → table partitioning → regional ownership → sharding only when bottlenecks are measured.
- **SLOs (to benchmark starting Phase 4 with k6):** Standard API p95 < 300 ms; job search p95 < 500 ms; candidate search / apply p95 < 1 s; RPO ≤ 5 min, RTO ≤ 30 min.

## 5. Testing, CI/CD & Operations (Blueprint pp. 14–15)

| Test Category | Tooling | Current Status |
| --- | --- | --- |
| Unit & rule tests | Vitest (`tests/*.test.ts`) | Active (stage rules, privacy, email, parser, handlers) |
| Type & static checks | `tsc --noEmit`, `eslint` | Active (CI workflow planned Phase 2) |
| Tenant isolation | SQL negative tests (`supabase/tests/rls_checklist.sql`) | Basic anon/trigger checks live; 2-agency suite Phase 2 |
| API & contract | OpenAPI 3.1 (`docs/openapi.yaml`) + route tests | Contract written Phase 1; automated checks Phase 2 |
| End-to-end | Playwright | Planned Phase 4 |
| Load / stress / soak | k6 progression (`100 → 1k → 5k → 10k → 25k → 50k → 100k`) | Planned Phase 4 |
| Recovery drills | Supabase PITR/backup restore + queue replay | Planned Phase 4 |

**Environments:** Development (local mock / dev Supabase) → Testing (CI) → Staging (synthetic data) → Production (restricted access, real workloads only after Stage B exit criteria pass).

## 6. Risk Register (Blueprint p. 17)

| Risk | Severity | Mitigation | Current Status |
| --- | --- | --- | --- |
| Data leakage / cross-tenant access | High | Pool RLS, explicit grants, signed URLs, 2-agency negative tests, audit logs | RLS + signed URLs live; negative tests Phase 2; audit logs Phase 3 |
| Unverified AI extraction / bias | High | Forced `confirmed: false`, human-in-the-loop review, no auto-reject | Enforced in code & UI |
| Duplicate applications / race updates | Medium | `UNIQUE (job_id, candidate_id)`, `version` optimistic lock, `Idempotency-Key` | Unique + lock live; idempotency Phase 3 |
| Stale search / lost side effects | Medium | Transactional `outbox_events` + retries + dead-letter queue | Planned Phase 3 |
| Database bottleneck | Medium | FK covering indexes (`0002_fk_indexes.sql`), pagination, pooling, replicas | FK indexes live; cursor pagination Phase 2–3 |
| Fraudulent employers / jobs | Medium | Employer verification, job moderation, reporting queue | Deferred to Phase 4 (Admin) |
| Premature microservices / cost | Low–Med | Modular monolith, managed starter tiers, measured extraction triggers | Active policy |
| Regional data inconsistency | Low (pilot) | Single authoritative write region today; versioned events before multi-region | Single region (`ap-south-1`) |
