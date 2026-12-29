# Product Requirements Document (PRD) — Recruitment Platform

> **Status:** Working draft v1.0 (29 Dec 2026) — reconciles the *Product Development Blueprint (16 Dec 2026)* with the current Right Advisors Stage A/B prototype (`fc3cc88`).
> **Companion docs:** [System Design](./system-design.md) • [OpenAPI Spec](./openapi.yaml) • [Stage B Scope](./stage-b-scope.md) • [Stage B Activation](./stage-b-activation.md) • [Parking Lot](../later.md)

## 1. Executive Summary & Goals

Build a production-grade recruitment platform combining the core hiring capabilities of LinkedIn, Naukri, and Indeed with structured applicant tracking (ATS), without attempting immediate feature parity. We ship **modular-monolith-first** for Right Advisors' agency pilot (Stage B) and expand cleanly toward multi-organisation marketplace scale only when evidence justifies it.

| Audience | Value Proposition | Pilot Status |
| --- | --- | --- |
| **Candidates** | Discover relevant jobs, build profiles, manage resumes, consent transparently, and track applications. | Portal live; job search & apply planned in Phase 3 |
| **Recruiters & Organisations** | Manage vacancies, review candidates, run strict stage pipelines, share privacy-filtered shortlists, and collaborate. | Dashboard, Kanban ATS, create job/client, add candidate, client shortlist live |
| **Clients (Hiring Managers)** | Review shortlisted candidates with permitted fields only (no login required) and submit Accept/Reject feedback. | Live RPC-backed public link wired in Phase 1B |
| **Administrators** | Verify organisations, moderate fraudulent jobs, manage access, audit activity, and fulfill retention/deletion requests. | Deferred to Phase 4 |

## 2. Competitor Reference (Blueprint p. 02)

| Platform | Capabilities Studied | What We Adopt First |
| --- | --- | --- |
| LinkedIn | Professional identity, networking, messaging | Verified profile identity + human-confirmed parsed details (networking/feed deferred to P2) |
| Naukri | Resume database, candidate filters, recruiter tools | Structured resume extraction, Postgres FTS candidate search (Phase 3), recruiter notes |
| Indeed | Job discovery and simple application flow | Mobile-first resume upload + one-click apply with unique/idempotent application guard |
| Workday / Greenhouse | Enterprise ATS workflows | Explicit stage-transition state machine (`lib/rules/stages.ts`), append-only history, optimistic locking, client feedback loop |

## 3. Prioritised Scope (P0 / P1 / P2)

### 3.1 Candidate Portal
- **P0 (Launch Essential):** Registration/login (Google OAuth & magic link), verification, explicit versioned consent (`consent-v1.0`), profile editing, education, skills, experience, private resume upload (PDF/DOCX ≤ 5 MB) with human confirmation (`AI-extracted — confirm`), job search, applications & live stage tracking, preferences.
- **P1 (Commercial Expansion):** Job recommendations, recruiter messaging, interview scheduling & reminders.
- **P2 (Advanced Capability):** Professional networking, social feed, AI career assistant.

### 3.2 Organisation & Recruiter Portal
- **P0 (Launch Essential):** Organisation verification, branches/departments *(post-pilot)*, recruiter membership & permissions, vacancy management, candidate search & filters *(Phase 3)*, ATS Kanban pipeline with shared stage rules, privacy-filtered client shortlist links, recruiter notifications, interview scheduling *(Phase 3)*.
- **P1 (Commercial Expansion):** Talent pools, bulk operations, analytics/reports, subscriptions, payments, usage credits.
- **P2 (Advanced Capability):** AI screening assistance, semantic matching, enterprise integrations (e.g., Zoho Recruit sync).

### 3.3 Administration & Compliance Operations
- Verify employers/organisations, investigate fraudulent jobs, moderate reports, configure regional settings, audit sensitive access/exports, monitor health, and coordinate data retention/deletion requests (`Phase 4`).

## 4. Core User Journeys & Acceptance Criteria

### Journey A — Candidate Registration & Resume Processing (Blueprint p. 10)
1. Candidate signs in via Google OAuth or email magic link (`/login` → `/auth/callback`).
2. Candidate accepts explicit versioned consent before saving profile/resume data (`consent_records` append-only insert).
3. Candidate uploads PDF/DOCX ≤ 5 MB → stored in private `resumes` bucket under `<agencyId>/<candidateId>/<timestamp>-<safeName>`.
4. Resume parser extracts structured fields with **`confirmed: false`** (`"AI-extracted — confirm"`). No automated rejection is permitted.
5. Candidate reviews/edits extracted fields and clicks **Confirm & save profile** → profile persists and `parsed_resumes.confirmed = true`.

### Journey B — Recruiter Candidate Discovery (Blueprint p. 10)
1. Authenticated recruiter queries only permitted records inside their tenant (`agency_id`) *(Phase 3 adds Postgres FTS filters)*.
2. Sensitive reads, exports, and permission changes are logged once `audit_logs` lands in Phase 3.

### Journey C — Application, ATS & Client Shortlist (Blueprint p. 10)
1. Candidate applies once per job (`UNIQUE (job_id, candidate_id)`); Phase 3 adds `Idempotency-Key` support.
2. Recruiter moves candidates along the 9 flexible stages stored in `public.pipeline_stages` (`sourced → screened → submitted → client_shortlisted → interview → offer → joined`, plus `rejected` / `withdrawn`).
3. Invalid moves are rejected identically by UI and RPC (`lib/rules/stages.ts` + `move_application_stage`), with optimistic locking (`applications.version`) blocking stale overwrites.
4. Recruiter shares only `screened` / `submitted` candidates via `/s/[token]`. `screened` auto-promotes to `submitted`.
5. Client opens `/s/[token]` **without login**; `get_public_shortlist` returns only permitted fields (hiding email, phone, expected pay, internal notes). Submitting feedback updates stages, appends `stage_history`, and notifies recruiters.

## 5. Non-Functional Requirements Summary

Detailed targets and scaling triggers live in [system-design.md](./system-design.md).
- **SLO targets (Blueprint p. 03, hypotheses):** standard API p95 < 300 ms; job search p95 < 500 ms; candidate search / application submission p95 < 1 s; async resume processing with visible status; RPO ≤ 5 min, RTO ≤ 30 min; availability 99.9% (launch) → 99.95% (maturity).
- **Security & privacy:** RLS on every table in `public`, private Storage with short-lived signed URLs, zero `service_role` exposure to clients, human oversight on all AI-extracted fields.
- **Internationalisation:** UTC timestamps stored in Postgres; deterministic display formatting (`Asia/Kolkata` currently in `lib/utils.ts`, per-user locale/timezone planned in Phase 3); multi-currency compensation strings (`€`, `₹`).

## 6. Stakeholder Decisions & Open Questions

| # | Decision | Current Working Default | Owner / Gate |
| --- | --- | --- | --- |
| 1 | **Tenancy model** (Blueprint p. 07 vs. repo) | **Option A — Agency pilot first** (`candidates.agency_id`); evolve to platform-wide `candidate_profiles` when multi-org marketplace opens | Pending final stakeholder sign-off |
| 2 | **Target jurisdictions & residency** (Blueprint p. 12) | Provisional reference: **India (DPDP Act 2023) + EU/Germany (GDPR)** for cross-border mandates | Legal counsel required prior to public launch |
| 3 | **Data retention & deletion windows** | Not yet confirmed; `deletion_requests` table planned in Phase 3 | Legal + Product |
| 4 | **Additional pipeline stages** | Keep 9 base stages (`pipeline_stages` table allows adding *Language Test*, *Documents*, *Visa* later via migration) | Pilot lead (see [stage-b-scope.md](./stage-b-scope.md)) |
| 5 | **Shortlist expiry default** | 7 days in DB (`0001_init.sql`); 14 days in mock seed — align via `SHORTLIST_EXPIRY_DAYS` | Product |
| 6 | **Commercial model, budget & team size** (Blueprint p. 17) | Solo developer + free/starter Supabase & Render tiers during pilot | Leadership |
