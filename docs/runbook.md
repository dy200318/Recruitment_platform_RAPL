# Operational Runbook — Right Advisors Recruitment Platform

> Covers Blueprint pp. 12, 14–15: environments, SLOs, smoke/E2E checklist, backup/restore drill, rollback steps, and manual security toggles.

## 1. Environments & Deployments

| Environment | URL / Target | `DATA_SOURCE` | Purpose |
| --- | --- | --- | --- |
| Stage A Demo | `https://right-advisors-demo.onrender.com/` | `mock` | Clickable static site (`./out`), fictional data only |
| Stage B Live Prototype | `https://recruitment-platform-rapl.onrender.com/` | `supabase` | Render Node Web Service + Supabase `ap-south-1` (`duetwiflvuanturnegxt`) |
| Local Dev | `http://localhost:3000` | `mock` or `supabase` | Developer validation |

## 2. SLO Targets & Alert Thresholds (Hypotheses — Validate with k6)

- Standard API latency: **p95 < 300 ms**
- Job search (`/jobs`): **p95 < 500 ms**
- Candidate search / application submit: **p95 < 1,000 ms**
- Error rate: **< 1%**
- Recovery targets: **RPO ≤ 5 min**, **RTO ≤ 30 min**
- Budget alarm: set spending alerts in Supabase & Render dashboards before onboarding real traffic.

## 3. Manual Security Toggles Required in Dashboards

1. **Supabase Auth → Sign In / Providers → Email:** **Leaked Password Protection** (HaveIBeenPwned check) is **deferred until Pro plan** (gated by Supabase to Pro Plans and up; current login flows are passwordless Google OAuth + Magic Link). As defense-in-depth on Free, set a strong minimum password length (`12+`).
2. **Supabase Auth → MFA:** require TOTP MFA for all `admin` and `lead` recruiter accounts before real candidate data enters production.
3. **Secrets rotation:** rotate `SERVICE_ROLE_KEY`, `RESEND_API_KEY`, and `LLM_API_KEY` immediately on suspected exposure; never prefix any secret with `NEXT_PUBLIC_`.

## 4. Verification & Smoke Checks

```powershell
# Automated local gates (matches .github/workflows/ci.yml)
pnpm run lint
pnpm exec tsc --noEmit
pnpm test
pnpm run test:e2e

# HTTP smoke check against any deployed URL (--stage-b verifies headers + /api/v1/jobs/)
node scripts/smoke-check.mjs https://recruitment-platform-rapl.onrender.com --stage-b

# Baseline k6 load check (staging / approved target only; requires k6 binary)
# $env:BASE_URL="https://recruitment-platform-rapl.onrender.com"; k6 run tests/load/baseline.k6.js
```

### E2E Smoke Checklist (Pre-Release / Playwright Target Flows)
1. **Recruiter login:** `/login` → magic link / Google OAuth → `/auth/callback` → `/dashboard`.
2. **Job & candidate lifecycle:** Create job (`Add job`) → open board → add candidate → move `sourced → screened` → attempt blocked `sourced → offer` (verify red alert).
3. **Client shortlist (no login):** Select screened candidate → **Submit for client review** → open `/s/<token>` in incognito → verify email/phone/CTC/notes hidden → submit Accept/Reject → confirm board & notification bell update.
4. **Candidate resume flow:** `/portal` → accept consent checkbox → upload PDF ≤ 5 MB → verify `AI-extracted — confirm` → **Confirm & save profile** → verify 5-minute signed URL download on `/candidates/[id]`.
5. **Job discovery & privacy ops:** `/jobs` search & apply (confirm duplicate guard) → `/candidates` search filters → `/admin` JSON export (confirm private recruiter notes excluded) + deletion request logged to `audit_logs`.

## 5. Rollback & Recovery Procedure

- **App rollback (Render):** open Render dashboard → *Events / Deploys* → redeploy previous green commit (`ca9745f`, `7a283f9`, etc.).
- **Schema rollback discipline:** keep all migrations **backward-compatible and additive** (`0001`–`0010`). Fix forward via a new migration rather than dropping columns in place during traffic.
- **Database restore drill (monthly before production):**
  1. Restore latest Supabase backup/PITR snapshot to a **separate staging project**.
  2. Run [`supabase/tests/rls_checklist.sql`](../supabase/tests/rls_checklist.sql) against the restored instance.
  3. Record actual restore duration and compare against `RTO ≤ 30 min`.
- **Incident communication:** use structured JSON logs from [`lib/services/logger.ts`](../lib/services/logger.ts) (PII auto-redacted), triage root cause, roll back or mitigate first, and log a brief post-incident review in `day-log.md`.
