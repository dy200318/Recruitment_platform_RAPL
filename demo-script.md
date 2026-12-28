# 10-Minute Live Demo Script (Day 3 Discussion Meeting)

> **Before starting:** Open the deployed URL (or `http://localhost:3000`). Confirm the **"Prototype — sample data"** banner is visible and the role switcher is set to **Recruiter**. If you rehearsed earlier, click **Reset sample data** in the bottom-left sidebar.

## 1. Recruiter Dashboard (2 min)
1. Start on `/dashboard`: *"This is your morning view as a recruiter."*
2. Point out the 4 live counters: **Open jobs (5)**, **Candidates in pipeline**, **Interviews this week**, **Joinings this month**.
3. Highlight the **Active mandates & stage summary** bars (try typing `Germany` in the filter box).
4. Point to **Today & awaiting action** on the right — notice the pending client shortlist (`/s/demo-shortlist-01`) and upcoming interviews.

## 2. Pipeline Board & Stage Rules (2 min)
1. Click **Registered Nurse (GNM) — Germany** (`/jobs/job-nursing-de`).
2. Drag **Ananya Thomas** from **Screened → Submitted**. Point out the success toast and column counts updating live.
3. Try an invalid move: drag **Neha Jose** from **Sourced → Offer**.
4. Show the **red blocked-move banner & toast**: *"The platform enforces pipeline rules so steps like screening or client approval aren't accidentally skipped — the same rule file runs on both UI and API in Stage B."*

## 3. Candidate Profile Drawer & Timeline (2 min)
1. Click **Meera Krishnan** (`cand-01`) to open the slide-over **Candidate quick profile** drawer (note the **Full page** option for `/candidates/cand-01`).
2. Highlight the **`AI-extracted — confirm`** badge on her parsed resume. Click **Confirm details** to show human-in-the-loop verification.
3. Scroll to **Timeline & notes** — show the complete multi-stage history. Add a short demo note (e.g. `"Ready for Tuesday clinical interview"`).
4. Point out the **WhatsApp**, **Email**, and **Download CV** buttons. Close the drawer.

## 4. Client Shortlist Link (2 min)
1. Click **Submit for client review** → tick 2–3 **Screened / Submitted** cards → **Send client link**, OR open **Pending shortlist** (`/s/demo-shortlist-01`) and switch the top-right role switcher to **Client**.
2. Emphasize: *"No client login required. Notice the privacy filter — phone numbers, personal emails, and internal recruiter notes are hidden."*
3. Mark **Meera Krishnan → Accept** (add comment: `"Strong ICU profile"`), **Deepak Mathew → Reject** (add comment: `"Prioritizing ICU ventilator experience first"`), then click **Submit decisions**.
4. Click **See decisions on board →** and show the **Client: accepted** / **Client: rejected** badges directly on the recruiter board!

## 5. Candidate Portal — Mobile-First (2 min)
1. Switch the top-right role switcher to **Candidate** (`/portal`).
2. Show the **mandatory consent checkbox** (`consent-v1.0`) — notice the Google and magic-link buttons stay disabled until consent is ticked.
3. Tick consent → click **Continue with Google (demo)**.
4. Show **My applications** with Meera's live progress stepper (synced with the recruiter board!).
5. Show the **Resume upload** box (mention PDF/DOCX ≤ 5 MB rule) and editable parsed profile form → click **Confirm & save profile**.

---

## Transition to Decision Checklist (Day 3 Meeting)
Close by walking through Section 12.2 of the Solo Prototype Plan:
- Are the pipeline stages right? (Any international stages like language test, visa, documents?)
- Which candidate fields are mandatory?
- Do clients get the shortlist link, or keep receiving emailed CVs?
- Is the candidate portal in Stage B, or recruiters only?
- Which job types go first?
- Replace Zoho Recruit later, or keep it in sync?
- Who are the 2–3 pilot recruiters and product owner?
- **Decision:** Go to Stage B / change first / stop?
