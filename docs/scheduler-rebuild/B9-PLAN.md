# B9 plan: Time

Status: **approved Dec 10, 2026, yes to all 4. Built Dec 10 (PROGRESS.md › B9).** Spec: `docs/demos/scheduler.html` › Time (`vTime`). Step text: PART-B.md › B9.

## 1. Job
The scheduler sees the week's punches, approves punch fixes without chasing anyone, and never loses the original time.

## 2. What's there today
- **Punches:** `evv_timesheets`.
  - Times: `clock_in_timestamp` / `clock_out_timestamp`, a backfilled `raw_*` copy, `rounded_*`, `corrected_*`.
  - The fix request: `edit_reason`, `edited_by/at`.
  - Review: `review_status` (clean / needs_review / approved / rejected), `review_note`, `reviewed_by/at`.
  - Link to the shift: `scheduled_shift_id`.
  - History: `edit_audit_history_log` (JSON).
- **Staff fixes** keep the original in `clock_*` and the fix in `corrected_*`. **Approving** (shared `reviewPunchFix`, used by Needs you and Documentation › Records) never touches times. Good.
- **Admin edits overwrite the original** in two places in Documentation › Records: the inline time cell (`records-tab.tsx` ~1146) and the record sheet (`record-detail-sheet.tsx` ~160). They write `clock_*`, `rounded_*` and `corrected_*`, and log the old value only in the JSON history. **CLAUDE.md lists this as a known defect awaiting your decision** *(question 1)*.
- **Billing** (`effectiveBillingTimes`) prefers an approved correction, then the **rounded** time, then the raw time. The old compliance desk bills from rounded times only. **CLAUDE.md lists raw vs rounded as your decision** *(question 4)*.
- **No admin screen lists the week's punches.** `dashboard.timeclock.tsx` is the staff time clock for non-client time, not a duplicate, so it stays.

## 3. The change
**Scheduler › Time** (`/dashboard/scheduler/time`), with a week picker (Sunday–Saturday):
- **One row per punch:** team member · shift (linked to it on the board, or **Unscheduled** when there's no `scheduled_shift_id`) · in · out · hours · status.
  - **In / out show the original.** If there's a fix, it shows next to it ("8:00p fix").
  - **Hours use the billing rule:** quarter-hour codes round each punch to the nearest quarter hour (`computeEntryUnits`); daily codes show plain hours. Totals add up rows and are never re-rounded.
  - **Status pills:** Approved · Fix waiting · Late (reason saved) · On shift · Missing clock-out · Unscheduled · Manual (admin-entered).
- **Filter chips** (kept in the URL): All · Fix waiting · Unscheduled · Missing clock-out · Manual.
- **Fix waiting rows:** **Approve fix** / **Ask for more detail**, using the same `reviewPunchFix` as Needs you.
- **Click a row → History drawer:** the original in/out, the fix (who asked, the reason, when), the review (who, when, note), any admin entry, and the JSON history in plain words. **The original always shows.**

**If you choose "corrections, never overwrite" (question 1):**
- **Fix this punch** (in the drawer) and **Add a punch** (for a missed visit, from Time and from Needs you' Missed visit row) save an **approved correction** with a required reason and the admin's name, marked **Manual**. The original `clock_*` is never changed. Billing already prefers approved corrections, so totals follow.
- **The two overwrite spots in Documentation › Records switch to this same function.** The overwrite code is deleted.

## 4. Behavior table
| Label | On click | Disabled or hidden when | User sees after |
|---|---|---|---|
| Week ‹ › | Changes the week | — | That week's punches |
| Filter chip | Filters (URL) | — | Filtered rows |
| Shift link | Opens the shift on the board | "Unscheduled" when no shift | Board drawer |
| Approve fix | `reviewPunchFix` approve | Without `timesheets` edit | "Fix approved"; the fix becomes the billed time |
| Ask for more detail | Note to the staff member; status → rejected with the note | Same | "Asked for more detail" |
| Row | Opens History | — | Original, fix, review, entries |
| Fix this punch *(q1)* | Correction form (new in/out, required reason) | Without `timesheets` edit | "Correction saved · original kept" |
| Add a punch *(q2)* | Form: person, shift, in, out, required reason | Same | "Punch added · marked Manual" |

## 5. Data
- **`evv_timesheets` only.** No new table or column: corrections use `corrected_clock_in/out` + `edit_reason` + `edited_by` + `review_status = 'approved'` + `is_edited_by_admin`. "Manual" = an admin-created row (`created_from` / `is_edited_by_admin`).
- **The original `clock_*` is never written after the clock-in itself** (question 1).

## 6. Delete
- The punch-fix review section in Documentation › Records (`time-correction-review-section.tsx`, 248 lines), if you agree fixes live in Needs you + Time *(question 3)*.
- The two admin overwrite paths in Records (`InlineTimeCell`, the record sheet's time save), replaced by the correction function *(question 1)*.

## 7. Done when (Dane on the Vercel preview)
1. Time shows this week's punches; a punch with no shift reads **Unscheduled**.
2. A staff fix request shows **Fix waiting**; **Approve fix** → the fix is billed and the row reads Approved; the History drawer still shows the original time.
3. **Ask for more detail** → the staff member sees it on My Time Corrections.
4. *(q1)* **Fix this punch** with a reason → the row shows the correction, Manual; History shows the original untouched.
5. *(q2)* From a Missed visit in Needs you, **Add a punch** → it appears in Time marked Manual, and the missed-visit row clears.

## 8. Out of scope
- Payroll export, EVV/UEVV export, the History tab (PART-B).
- **The billing math itself** *(question 4)*.
- The old compliance desk (Documentation / Finances work later).

## Questions for Dane (both 1 and 4 are on CLAUDE.md's "ask Dane" list)
1. **How admin time edits are stored.** Today an admin's edit **overwrites** the original clock-in and clock-out, and the old value survives only in a history log. Recommended: **an admin edit is saved as an approved correction**, exactly like a staff fix but pre-approved, with a required reason and the admin's name. **The original punch is never changed.** Billing already uses approved corrections first, so nothing else changes. *Recommended: corrections, never overwrite.*
2. **Admin-entered punches** (the Missed visit "they worked it: add the punch" we held back in B5): allow them on Time and in Needs you, saved the same way and marked **Manual**, with a required reason? *Recommended: yes, once 1 is "corrections".*
3. **Punch-fix review moves out of Documentation › Records** into Scheduler › Time (Needs you keeps its rows), and the Records section is deleted? One less copy. *Recommended: yes.*
4. **Raw vs rounded billing time.** The contract rule is to round each punch's duration to the nearest quarter hour from the raw times (`computeEntryUnits`). But billing still falls back to pre-rounded clock times when there's no correction, and the old compliance desk uses rounded times only. **Leave billing math unchanged in B9** and settle raw vs rounded when we rebuild Finances / billing? *Recommended: yes, decide it there. Time shows hours with the contract rule.*
