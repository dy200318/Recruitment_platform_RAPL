# Stage B Scope Sheet & Sign-Off Status

> **Status:** Approved to proceed directly into Stage B without a separate Day 3 meeting (confirmed 28 Dec 2026). Pipeline stages remain alterable via the flexible `pipeline_stages` table. No real candidate resumes or personal data enter the platform until live Supabase RLS tests pass.

## Current Decisions (Pre-Filled from Stage A Demo)

| Topic | Default / Current Choice | Status | Notes |
| --- | --- | --- | --- |
| **Pipeline stages** | 9 stages: `sourced`, `screened`, `submitted`, `client_shortlisted`, `interview`, `offer`, `joined`, `rejected`, `withdrawn` | Flexible / changeable later | Stored as `TEXT` FK to `pipeline_stages` (not a rigid Postgres `ENUM`), so stages like *Language Test*, *Documents*, or *Visa* can be added or reordered later without rewriting history. |
| **Stage rollback policy** | **Option A**: one-step rollback across `sourced ↔ screened ↔ submitted ↔ client_shortlisted ↔ interview`; `offer` forward/exit-only; `joined` terminal | Confirmed | Enforced identically in `lib/rules/stages.ts` (UI + API). |
| **Client shortlist privacy** | Permitted fields only (name, role, experience, city, summary, skills, notice, languages, certifications); hides phone, email, expected pay, and private recruiter notes | Confirmed | Enforced via `projectClientShortlistCandidate()` and token-gated SQL RPC `get_public_shortlist`. |
| **Recruiter notifications** | Top-header bell showing unread client shortlist decisions and comments inline without opening each job board | Confirmed | Backed by `notifications` table in Stage B. |
| **Role-scoped navigation** | Recruiter sees all mandates & pipelines; Client sees only shortlist link; Candidate sees only portal & own applications | Confirmed | Enforced via Supabase Auth + RLS in Stage B. |
| **Candidate Portal** | Included in Stage B schema (`consent_records`, private `resumes` bucket, self-only RLS) | Recommended Yes | Already built in Stage A (`/portal`). |

## Open Decisions to Sign Off in Meeting

- [ ] **Future international stages:** Do we want to add *Language Test*, *Documents*, or *Visa Processing* after pilot launch, or before?
- [ ] **Mandatory candidate fields:** Confirm required fields before moving `sourced → screened` (e.g., phone, city, notice period, expected pay, language level).
- [ ] **Client review workflow:** Shortlist link (`/s/[token]`) only, or also attach watermarked PDF CVs via email?
- [ ] **Shortlist link expiry:** Default 7 days (current seed) or 14 days?
- [ ] **First pilot job types:** Confirm which 2–3 mandates go live first (e.g., Nursing Germany, Ausbildung, Java Developer).
- [ ] **Zoho Recruit:** Keep separate for pilot, sync later, or plan migration? *(Parked in `later.md` until Stage B exit.)*
- [ ] **Pilot users:** Name 2–3 pilot recruiters and 1 product owner for sign-off.
- [ ] **Go / No-Go:** Approve moving to live Supabase project and running RLS isolation tests before uploading any real candidate data.

## Stage B Exit Criteria (Before Any Real Candidate Data)

1. Live Supabase project provisioned (Postgres, Auth, private `resumes` Storage bucket).
2. `supabase/migrations/0001_init.sql` applied cleanly.
3. All RLS isolation tests pass:
   - Recruiter sees only their agency's records.
   - Candidate can read/update only their own profile, consent, and applications.
   - Anonymous / client requests cannot read `candidates`, `notes`, or `applications` directly — only permitted projections via `get_public_shortlist(token)`.
4. Resumes upload/download strictly via short-lived signed URLs (PDF/DOCX ≤ 5 MB).
5. `version` optimistic locking prevents conflicting concurrent stage updates.
6. `DATA_SOURCE=supabase` switches off static export cleanly and runs all API routes server-side.
