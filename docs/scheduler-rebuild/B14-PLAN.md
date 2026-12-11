# B14 + B18 plan: Phone home notes and clock-out, Note settings

Status: **approved Dec 10, 2026, yes to all 5; built Dec 10 (branch `claude/busy-cray-w323d6`, see PROGRESS.md › B14).** Applied: `20261210231905_scheduler_home_shift_notes`. Spec: `docs/demos/daily-notes.html` › Staff phone (Sara, Johnny) and Office › Note settings. Step text: PART-B.md › B14, B18. **Cut** (PART-B top): the House log, DSG van times, day-program minimums.

## 1. Job
Before leaving, a home's staff member writes about every resident they supported, so leads don't chase notes later. The owner sets the note minimum once.

## 2. What's there today
- **Home staff can't clock in or out on a home shift.**
  - Every punch must name one client, and a home shift (e.g. Maple 3p–11p) has none. B12 had to hide Clock in for those shifts.
  - The general time clock saves elsewhere, linked to no shift and no home.
- **Notes:**
  - 1:1 shifts write one note at clock-out in the punch pad (30 words, then a Nectar check).
  - Host homes write a daily note on Daily Logs (also 30 words, hard-coded).
  - **Nothing exists for a home shift's per-resident notes**, group activities, "I didn't support Riley", a supervisor override, or "Sent back → Fix entry" with the original kept.
- **No note settings anywhere.** The minimums are hard-coded (30, and a stale "50" on one screen).
- **Absences:** the client's absence record exists, and B7's home page counts absence days against the plan year.
- **Nectar can draft a note today** on the 1:1 clock-out and the host-home hub. The spec says Nectar never drafts staff notes on home shifts.

## 3. The change
### On the phone, during a home shift (Today › the shift → **Home shift** page)
- **Clock in / Clock out** for the home shift *(question 1)*.
- **Who's home:** each resident is **Home** or **Absence day** *(question 2)*. An absence day needs a reason, saves the client's absence for that date, and counts against the plan year.
- **My notes:** one section per resident who's home.
  - Tap their plan goals to open a box for each, plus **Other support**.
  - A live word count against the agency minimum. Autosave as they type.
- **Group activity:** pick 2+ residents and write it once. It counts for everyone tagged *(question 5)*.
- **Before you clock out** lists anyone under the minimum, or with a goal picked but its box empty. For each one:
  - **Go to section**;
  - **I didn't support Riley** (Asleep my whole shift · With family or a visitor · Refused support · Another staff supported them);
  - **Supervisor override** *(question 3)*.
- **Sent back to you:** entries the lead sent back, with the reason. **Fix entry** edits and resends; the original stays on record. The lead's "send back" button comes with notes review (B16).
- Entries written after midnight file to the next day.
- **No Nectar drafting or AI on home notes.**

### Office › Scheduler settings › **Notes** (B18)
- **Words per resident per shift** (default 20; under 5 refused with the reason) *(question 4)*.
- **Save minimums** → toast. Applies to shifts that start after saving.

## 4. Behavior table
| Label | On click | Disabled or hidden when | User sees after |
|---|---|---|---|
| Clock in (home shift) | Starts a home punch linked to the shift | Outside the clock-in window; existing clock-in rules | "Clocked in · Maple" |
| Home / Absence day | Sets the resident's day; absence asks for a reason | After clock-out | Section shows or hides |
| Goal chip | Opens / closes that goal's box | — | Box with word count |
| Add group activity | Pick 2+ residents, write once | Fewer than 2 residents home | Counts on each tagged resident |
| I didn't support … | Pick a reason | — | Resident clears in "Before you clock out" |
| Supervisor override | *(q3)* | — | "Supervisor override" on that resident |
| Clock out | Closes the punch | While anything in "Before you clock out" is open | "Clocked out · notes sent" |
| Fix entry | Edit text → resend to lead | — | "Sent back to your lead · original kept" |
| Save minimums (Settings › Notes) | Saves words per resident | Under 5 → refused with reason | "Minimums saved" |

## 5. Data
- **Home punches go in the same punch table** (`evv_timesheets`) so they show in Scheduler › Time:
  - new entry type `Home_Shift`, linked to the shift;
  - no client and no Medicaid IDs on that type only (a check keeps them required for every other type).
  - Home staff aren't EVV (RHS), so there's no GPS.
- **Notes are `daily_logs` rows.** New columns:
  - `entry_kind` (goal / other / group / not_supported);
  - `scheduled_shift_id`;
  - `goal_id` (from the client's plan goals);
  - `group_id` (links the copies of one group activity);
  - `original_text` (kept when a sent-back entry is fixed).
  - Sent back uses the existing `status = rejected` + `denial_reason`.
- **Absence day** = a `client_absences` row for that date, the one place absences already live. No new table.
- **Supervisor override** = an entry in the punch's history (who, reason, which resident), shown on the timesheet in Time.
- **Note minimum** = one column on the agency's scheduling settings (`note_min_words`, default 20).

## 6. Delete
- The hard-coded 30-word minimum and the stale "50-word" text, if you choose one setting for every note *(question 4)*.
- Nothing else yet: the host-home Daily Logs page and its missing-note list are rebuilt in B16–B17.

## 7. Done when (Dane on the preview)
1. As Sara on a Maple home shift: **Clock in** works from Today, and the punch shows in Scheduler › Time.
2. Clock out is refused while Riley's section has 12 of 20 words.
3. Picking a goal with an empty box blocks clock-out until it's filled or unpicked.
4. A group activity tagged to Riley and Sam satisfies both.
5. Marking Jo's absence day shows the absence on her client record and on the home page's absence-day count.
6. A supervisor override needs a reason and shows on the timesheet in Time.
7. Settings › Notes: changing the minimum to 30 changes the next shift's clock-out check.

## 8. Out of scope
Notes review and send back (B16), the daily note page (B17), offline clock-in (moves to its own step; it touches every clock-in, not just homes), the House log and DSG (cut).

## Questions for Dane
1. **Home shifts get their own Clock in / Clock out on the phone,** saved in the same punch table as every other punch (so they show in Time), with no client on the punch. *Recommended: yes.*
2. **Who's home is just Home or Absence day.** An absence day needs a reason and is saved as the client's absence for that date, which already counts against the plan year. The demo's "Away part of the day" would be one more status with no billing effect; staff can say it in the note instead. *Recommended: just Home / Absence day.*
3. **Supervisor override at clock-out.** In the demo the supervisor types their reason on the staff member's phone. That only works if they're standing there. Recommended instead:
   - the staff member taps **Ask for an override**, which lets them clock out;
   - the lead sees "Notes short · override asked" in Needs you;
   - the lead gives the override with a required reason (someone with Timesheets edit), saved to the punch's history.
   *Recommended: Ask for an override → lead decides in Needs you.*
4. **One minimum for every staff note.** One "words per resident per shift" setting (default 20) used by home notes, 1:1 clock-out notes and host-home daily notes, replacing the hard-coded 30? Or keep 30 for 1:1 and host homes and use the setting only for home shifts (as the spec says)? *Recommended: one setting everywhere.*
5. **Group activity** is saved as the same entry on each tagged resident's notes, linked together, so each resident's record is complete on its own. *Recommended: yes.*
