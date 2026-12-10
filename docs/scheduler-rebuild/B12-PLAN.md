# B12 plan: Phone — Today, Schedule, Open shifts

Status: **approved Dec 10, 2026, yes to all 5. Built Dec 10 (branch claude/busy-cray-w323d6, not pushed); see PROGRESS.md › B12.** Migration applied: `20261210201744_scheduler_staff_confirm_shift` (staff may set `confirmed_at` on their own published shift). Spec: `docs/demos/scheduler.html` › Team member phone. Step text: PART-B.md › B12. Vans are cut (no riders, no driver filter).

## 1. Job
A team member knows where to be, confirms it, and picks up hours without calling the office.

## 2. What's there today
- **My Schedule** (`src/routes/dashboard.schedule.tsx`, 923 lines) stacks everything on one page:
  - header, HHS banner, "Mark N updates as seen" (a phone-only last-seen time);
  - time off and open shifts panels;
  - B4 change cards and escalation asks (both must stay);
  - Day / Week / Month list with **Accept / Decline** (Decline uses a browser pop-up for the reason);
  - a day-program section (0 sessions live; day program is cut until a customer runs DSG);
  - the general time clock.
- **A second "today" card** on the staff home (`today-hero.tsx`, 458 lines, with its own two hooks). It duplicates Today.
- **Can't make it** lives on the shift page with a free-text reason. It already creates a `shift_callouts` row, which Needs you reads.
- **Confirm doesn't work yet.** `scheduled_shifts.confirmed_at` exists, but the database guard on staff edits rejects it. Nothing writes it.
- **Open shifts** list every open shift. Only vans are filtered, not the full rules. Taking one already runs the rules and follows your per-home approval setting.
- **Pay:** only 3 team members have an hourly rate, and staff can read their own rate only through the protected lookup.
- **"Who else is on":** nothing yet. Staff can't read coworkers' home shifts directly, so it has to come from the server (names and times only).

## 3. The change
My Schedule becomes three tabs, phone-first (desktop shows the same tabs, centered):

- **Today:**
  - The current or next shift: time, place (client or home), "who else is on" (first names, times).
  - **Confirm** · **Clock in** (opens the existing punch pad; rules unchanged) · **Details** (the shift page) · **Can't make it**.
  - **Can't make it** has reason chips (Sick · Family emergency · Car trouble · Other + a note) and uses the existing call-out, so it lands in Needs you.
  - A 1:1 shift names the client; a home shift names the home.
  - **Card alerts:** "Your CPR card expires in 9 days · Upload" (the same 14-day rule as Needs you).
  - The B4 change cards and escalation asks stay at the top. The general time clock stays where your setting turns it on.
- **Schedule:**
  - Week / Month, with **Confirm all** for the week's unconfirmed published shifts.
  - Each shift shows Confirmed or "Confirm"; tapping opens Details.
- **Open shifts:**
  - Only shifts this person passes the rules for (same `rules.ts`).
  - Time, place, hours, a pay estimate *(question 2)*.
  - **Take it** (the existing claim: auto-assign or waits in Needs you per your home setting) · **Pass** *(question 3)*.

## 4. Behavior table
| Label | On click | Disabled or hidden when | User sees after |
|---|---|---|---|
| Today / Schedule / Open shifts | Switches tab (URL) | — | That tab |
| Confirm | Sets `confirmed_at` on their own shift | Hidden once confirmed, or not published | "Confirmed" |
| Confirm all | Confirms all their unconfirmed published shifts in the week | Hidden when none | "N shifts confirmed" |
| Clock in | Opens the punch pad for that shift | Hidden before the clock-in window; existing rules apply | Punch pad |
| Details | Opens the shift page | — | Shift page |
| Can't make it | Reason chips + optional note → call-out | Hidden after clock-in or once called out | "Your lead has been told"; the shift shows in Needs you |
| Upload (card alert) | Opens My evidence | — | Upload page |
| Take it | Existing claim (rules checked) | — | "It's yours" or "Sent to your lead for approval" |
| Pass | Hides the shift from their list *(q3)* | — | Shift leaves the list |

## 5. Data
- **No new table.**
- **One migration:** let staff set `confirmed_at` on their own shift (add it to the staff-edit guard's allowed columns). A server function checks it's theirs and published.
- **Accept / Decline go** *(question 1)*: Confirm replaces Accept; Can't make it replaces Decline. 0 shifts are accepted or declined live.
- **"Who else is on"** and **the open-shifts filter** are server functions: names and times only, no client details beyond what the person already sees.

## 6. Delete
- The old body of `dashboard.schedule.tsx`: the route becomes ≤ 80 lines.
- Its "Mark N updates as seen" (the B4 change cards replace it).
- Its day-program section *(question 5)*.
- Accept / Decline (`respondToShift` and its bar) *(question 1)*.
- `today-hero.tsx` and its two hooks: the staff home shows the new Today card instead *(question 4)*.
- Kept for B13: the time-off and swap dialogs, My Time Corrections.

## 7. Done when (Dane on the Vercel preview, signed in as a team member)
1. Today shows the next shift with who else is on; **Confirm** → Confirmed (and the board shows it confirmed).
2. **Can't make it** → Sick → the shift shows in your Needs you as a call-out.
3. **Schedule › Confirm all** confirms the week.
4. **Open shifts** shows only shifts that person qualifies for; **Take it** → assigned or waiting in Needs you per the home setting.
5. A team member with a card expiring within 14 days sees the alert on Today.

## 8. Out of scope
Requests and Me (B13), notes and clock-out (B14), offline clock-in (B14), vans.

## Questions for Dane
1. **Confirm replaces Accept / Decline.** Today a team member can Accept or Decline a published shift; nobody has used it. Simpler: **Confirm** ("I'll be there") and **Can't make it** (tells the lead, shows in Needs you). *Recommended: yes, delete Accept / Decline.*
2. **Pay estimate on open shifts.** Show "about $96" (their hourly rate × hours, before overtime or differentials), or leave pay off? Only 3 team members have a rate entered; others would see no estimate. *Recommended: show it, labeled "estimate".*
3. **Pass on an open shift.** Hides it from that person's list. Should the office see who passed (a small new record), or just hide it on their phone? The escalation ladder already has its own "Can't". *Recommended: just hide it on their phone, no new table.*
4. **One "today" card.** The staff home has its own today card that duplicates this. Replace it with the new Today card and delete the old one? *Recommended: yes.*
5. **Remove the day-program section from My Schedule.** Day program is cut until a customer runs DSG, and there are 0 sessions. *Recommended: yes, remove it.*
