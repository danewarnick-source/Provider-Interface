# Roadmap: where we are and what's next

Read this before planning or building anything. Update it at the end of every session ("update the roadmap and decisions, then commit"). Owner decisions are in `docs/decisions.md`.

**Next up:** B13 (Phone: Requests and Me) is built on branch `claude/busy-cray-w323d6`, committed locally, awaiting its PR and Dane's check on the preview (`docs/scheduler-rebuild/PROGRESS.md` › B13). After merge: apply Phase B `20261210221900_scheduler_b_drop_open_swap_read` when Dane says so. B12 is live (PR #519); the re-confirm trigger and the Add-a-punch change are on this branch.

## The vision (Dane, Nov 13, 2026)
- **One platform for Utah DSPD providers, built for the admin side first.** Staff screens exist to feed admins clean records.
- **What makes us different:** we save companies time and money. The platform reviews the paperwork, tells staff when something is missing or late, and pulls exactly what's needed at audit time.
- **As simple as possible.** The fewest code files and database tables that still do the job. Every rebuild deletes the old system it replaces, and anything the scope of work (DHHS91172) doesn't need is cut.
- **Phase 1: what the scope of work requires.** Phase 2: features that help agencies run better, added later.
- **Two checks on every feature:**
  1. **Competitors** (Connecteam, AxisCare, Therap, and similar care platforms): what do users love or need that we're missing? These are a gauge only; we never copy their look or names.
  2. **Rules** (DHHS91172, DSPD, Medicaid HCBS): what does the contract require that the feature must enforce, remind about, or produce for an audit?
- **Every feature is a demo first.** The demo works from start to finish with fake data, every button does something, and it remembers changes while you click around. Dane tests it and asks for changes. Once he approves, it's saved in `docs/demos/` and the real build must match it.

## How each tab gets done
1. **Audit:** what the tab does today, which tables and files it uses, and what's dead. **Source-of-truth check:** every fact the tab shows, its owner (Clients, Team members or Settings; see `docs/SOURCE_OF_TRUTH.md`), and every copy the tab keeps. The build deletes the copies.
2. **Compare:** competitors and contract rules, written as a short "keep / add / cut" list.
3. **Demo:** a clickable page with fake data. Dane revises it until he approves.
4. **Build:** small PRs straight into `main`, each one deleting what it replaces. No more than 2 PRs waiting for Dane at once.
5. **Live:** Dane merges. Update the scoreboard and move to the next tab.

## Admin tabs
Status: `audit` → `demo` → `demo approved` → `building` → `live` (✅ = rebuilt before this roadmap and live).

| Tab | Status | Notes |
|---|---|---|
| Team Members | ✅ live | Rebuilt Sept 28–30. Re-check against competitors later. |
| Clients | ✅ live | Rebuilt Oct 6–22 (incl. Meds, progress summaries). |
| **Scheduler** | **building (Part B) · demo approved Nov 13 · B1–B5 built** | Demo: `docs/demos/scheduler.html`, `docs/demos/daily-notes.html`. Plan: `docs/scheduler-rebuild/PART-B.md` (B1–B20). B1 #498 and B2 #499 open, both 13 commits behind `main`; their DB changes went live Oct 23. B3–B20 not started. |
| Daily Logs | not started | Part B (B16–B19) rebuilds notes; decide whether this tab merges into it. The host home "can this day bill" grid and missing-note alerts belong here (moved out of the scheduler Nov 13). |
| Evidence | not started | |
| Summaries | not started | |
| Documentation | not started | |
| Finances | not started | |
| Training | not started | |
| Inbox | not started | |
| Settings | not started | |
| Nectar + Knowledge base | built, not live | PR #484 (N1–N6) points at retired `staging`, 99 commits behind `main`. Its DB changes went live Oct 13–14. Rescue it when we reach this tab: rebase onto `main`, retarget, test, merge. |
| Human Rights Committee | not started | |
| Home | not started | Do last; it summarizes the other tabs. |

## Other loose ends
- **Denim design system (PR #469):** 314 commits behind `main`. Kept open as a reference for the look; redo it later.
- **Phase B cleanup files waiting for Dane's OK:** see `supabase/migrations/*_b_*.sql` not yet in live history.
- **Host home source fix:** done. Live since PR #504; the Phase B cleanup (`20261113040659_host_homes_b_drop_setting_and_hhp_name.sql`) was applied Nov 13.
- **Duplicate facts:** listed under "Known duplicates" in `docs/SOURCE_OF_TRUTH.md` (first: who a client's host is, stored three ways). Fix each before the feature that depends on it.
- **Known defects and open owner questions:** see the "Don't decide these" list in `CLAUDE.md`.

## Scoreboard (lower is better)
| Date | Tables (public) | Code files in `src/` | Lines in `src/` |
|---|---|---|---|
| 2026-11-13 | 274 | 1,773 | 376,664 |
| 2026-11-13 (after B1 + B2 + B3) | 274 | 1,820 | 378,853 |
| 2026-11-18 (after Settings › Homes + cleanup) | 271 | 1,841 | 378,723 |
| 2026-12-10 (after overdue cleanups: training backups, meal planner, client leftovers, Meds M6, Clients P12) | 239 | 2,002 | 399,200 |
