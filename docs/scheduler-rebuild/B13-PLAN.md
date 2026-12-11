# B13 plan: Phone — Requests and Me

Status: **approved Dec 10, 2026, yes to all 5; built Dec 10 (branch `claude/busy-cray-w323d6`, see PROGRESS.md › B13).** Applied: `20261210221834_scheduler_availability_and_give_aways`. Phase B after merge: `20261210231218_scheduler_b_drop_open_swap_read`. Spec: `docs/demos/scheduler.html` › Team member phone › Requests, Me. Step text: PART-B.md › B13.

## 1. Job
A team member handles time off, availability, give-aways, swaps and their own punches from the phone, without calling the office.

## 2. What's there today
- **Time off:** a pop-up with dates and a type. **It doesn't show which shifts the person would miss.** Needs you already handles it (approve → each affected shift needs cover).
- **Swaps:** a pop-up that lists **every** coworker (not checked against the rules) plus "Anyone".
  - **The coworker's Accept / Decline has no screen.** The server side exists; nothing calls it.
  - Needs you already approves accepted swaps through the rules.
- **Give away part of a shift:** doesn't exist.
- **Availability:** **nowhere to store it.** The rule ("scheduled on a day they marked unavailable", a warning) exists but is never fed, and the board shows nothing.
- **Punch fixes:**
  - **Staff can only ask for a fix at clock-out.** There's no way to fix an older punch.
  - **"Add a missed punch" saves the staff member's own entry as Approved,** with no lead review.
  - My Time Corrections is a separate read-only page.
- **Cards:** My evidence (upload) exists; B12's Today alert links to it.
- **Notification settings** (reminder time, quiet hours, digest) exist **only agency-wide in Settings, and nothing sends with them yet.** There are no shift reminders or phone push yet.

## 3. The change
My Schedule gets two more tabs: **Today · Schedule · Open shifts · Requests · Me**.

### Requests (sub-tabs: Time off · Availability · Give away or swap)
- **Time off:**
  - Dates, type (PTO, Sick, Personal, Unpaid, Other), note.
  - **Before sending, it lists the shifts they'd miss** ("2 shifts need someone else: Tue 3p–11p Maple…").
  - Their requests are listed with status, and pending ones can be cancelled.
- **Availability:**
  - Days they can't work (e.g. every Tuesday), every-other-weekend off (which weekend), and max hours a week.
  - Saved for that person *(question 1)*. The board greys those days ("Unavailable · Every Tue", "Off weekend"), and the existing rule warns when someone is scheduled there. Max hours adds one warning line through the same rule engine.
- **Give away or swap** (pick one of their upcoming shifts):
  - **Give away**, the whole shift or a part ("I can stay until 7p"). It goes to Needs you as "Give-away" with **Split and offer the part** / **Keep whole shift** *(question 2)*. Approving shortens their shift and creates an open shift for the rest. The open shift then goes through the normal Open shifts, offers and escalation.
  - **Swap** with a named coworker. **Only coworkers who pass the rules for that shift are listed** *(question 3)*. The coworker sees "Ben asked you to take Tue 3p–11p · Accept / Decline" on their Requests tab and Today. After they accept, it goes to Needs you (already built).

### Me
- **My cards:** each card with its expiry; Upload opens My evidence.
- **My punches** (last 30 days): in / out / hours / status.
  - **Fix it** (time + required reason) sends a fix to the lead: Fix waiting in Time and Needs you, using the same review as today.
  - **"I forgot to clock in"** adds a missed punch **waiting for the lead's review**, not approved *(question 4)*.
  - This replaces the My Time Corrections page.
- **Notifications:** *(question 5)*.

## 4. Behavior table
| Label | On click | Disabled or hidden when | User sees after |
|---|---|---|---|
| Requests / Me tabs | Switch tab (URL) | — | That tab |
| Send time-off request | Saves the request, tells the approver | No dates | "Sent · 2 shifts need someone else" |
| Cancel (time off) | Cancels a pending request | Not pending | "Cancelled" |
| Save availability | Saves days off, every other weekend, max hours | — | "Saved"; the board shows it |
| Give away | Pick whole or "until / from" time → request | Shift started or past | "Sent to your lead" |
| Swap | Pick a qualified coworker → request | No qualified coworkers ("No one free and trained for this shift") | "Sent to Leo" |
| Accept / Decline (coworker) | Answers the swap | — | "Accepted · waiting for your lead" / "Declined" |
| Split and offer the part (Needs you) | Shortens the shift, creates the open part | — | "Split · the part is open" |
| Keep whole shift (Needs you) | Denies; tells the team member | — | "Kept" |
| Fix it | New in/out + reason → Fix waiting | Already waiting or approved | "Sent to your lead" |
| I forgot to clock in | Shift/client, in, out, reason → punch waiting for review | — | "Sent to your lead" |
| Upload | Opens My evidence | — | Upload page |

## 5. Data
- **New table `staff_availability`** (one row per team member): unavailable weekdays, every-other-weekend start date (or none), max hours a week, updated by/at. *Reason: availability is a team member fact with no home today; the rule engine already expects it.* Owned by Team members (SOURCE_OF_TRUTH.md gets a row), editable by the person and by schedulers.
- **`shift_swap_requests` gets two columns:** `part_starts_at` / `part_ends_at` (the part given away; empty = whole shift), plus `kind` (`swap` | `give_away`). *Reason: give-aways are swap requests with no coworker; one table, not two.*
- Staff punch fixes and missed punches: one staff server function on `evv_timesheets` (corrected times + reason + `review_status = needs_review`, or a new `Manual_Entry` row needing review). The original is never changed.
- Notifications reuse existing types (`swap_request`, `time_off_requested`, `timesheet_exception`) and are told apart by `related_type`. No client names.

## 6. Delete
- `request-time-off-dialog.tsx`, `request-swap-dialog.tsx`, `my-time-off-panel.tsx`.
- The "Anyone (open swap)" option (give-away replaces it).
- `dashboard.my-time-corrections.tsx` (its links point to My Schedule › Me).
- The punch pad's browser-side fix write at clock-out moves to the same staff function.
- The staff path of "Add timesheet manually" that saves the person's own entry as Approved.

## 7. Done when (Dane on the preview)
1. A time-off request lists the shifts first, then shows in Needs you.
2. Marking Tuesdays unavailable greys Tuesdays for that person on the board, and scheduling them there warns.
3. A partial give-away ("until 7p") shows in Needs you; **Split and offer the part** leaves them 3p–7p and makes 7p–11p an open shift.
4. A swap lists only qualified coworkers; the coworker accepts on their phone; Needs you approves.
5. **Fix it** on an old punch shows as Fix waiting in Time; "I forgot to clock in" shows as waiting, not approved.

## 8. Out of scope
Notes and clock-out (B14), phone push / SMS, shift reminders.

## Questions for Dane
1. **Availability takes effect right away** (the lead sees it on the board and gets a notice), with no approval step? It only ever warns, never blocks. *Recommended: yes, right away.*
2. **Give-aways go to the lead first** (Split and offer / Keep whole shift) before anyone else can take them? *Recommended: yes, the person stays on the shift until the lead approves.*
3. **Swaps only with a named, qualified coworker,** and "Anyone" goes away (Give away covers that)? *Recommended: yes.*
4. **A team member's own missed punch or fix always waits for the lead's review** (today a self-added punch is saved as Approved)? My Time Corrections folds into Me and is deleted. *Recommended: yes.*
5. **Personal notification settings** (reminder lead time, quiet hours, digest) — nothing sends reminders or phone pushes yet, so these switches would do nothing. **Leave them out of B13** and add them when we build reminders and push? *Recommended: leave them out for now.*
