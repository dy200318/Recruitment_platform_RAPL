# Right Advisors — Recruitment Platform (Solo Prototype)

Built following the **Solo Prototype Plan** (`Stage A: Clickable Demo` → `Stage B: Thin Working Prototype`).

## Stack
- **Frontend:** Next.js 15 (App Router), TypeScript, Tailwind CSS, shadcn-style UI components, `dnd-kit`
- **Tests:** Vitest (unit tests for `lib/rules/stages.ts`)
- **Backend (Stage B):** Supabase (Postgres + RLS, Auth, Storage)

## Run Stage A (Mock Data, Static Export)
```powershell
pnpm install
pnpm dev      # http://localhost:3000 (DATA_SOURCE=mock by default)
pnpm test     # Vitest stage-rule unit tests
pnpm build    # Static export to ./out
```

## Screens (Stage A — All 5 Complete)
1. `/dashboard` — Recruiter dashboard (KPIs, stage summary bars, Today list)
2. `/jobs/[id]` — Job pipeline board (`dnd-kit` drag-and-drop + blocked-move rules + candidate drawer)
3. `/candidates/[id]` — Candidate profile, parsed resume review, timeline, notes, WhatsApp/email/CV
4. `/s/[token]` — Client shortlist page (permitted fields only, Accept / Reject / Comment)
5. `/portal` — Candidate portal (consent sign-up, resume upload validation, profile review, live status)

See [`demo-script.md`](./demo-script.md) for the 10-minute Day 3 walkthrough script.

> **Note:** Stage A uses fictional sample data only. Changes live in browser memory and reset on refresh.
