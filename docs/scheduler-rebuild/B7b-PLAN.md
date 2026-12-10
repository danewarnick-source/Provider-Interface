# B7b plan: host away → coverage

Status: **approved, built** (Dec 10, 2026; see PROGRESS.md). Dane: yes to questions 1–3, 5, 6; question 4 = **HHS**. Spec: `docs/demos/scheduler.html` (v2, approved Nov 13): Needs you › "Host away", Clients view › "Host away…" and the red "Host away · no coverage" cells. Decision (Nov 13): a host home's host is never scheduled; the scheduler covers only agency staff visits and **host-away coverage**.

## 1. Job
When a host family is away, the admin records it once. The platform makes sure every resident of that home is either covered by agency staff or recorded as staying somewhere else, and keeps asking until one of those is true.

## 2. What's there today (live, Dec 10)
- **Host homes:** `teams.team_type = 'host_home'`. The host is the home's lead (`teams.manager_id`, a team member). True North's Harper Host Home has 1 resident and **no host set**.
- **Time off:** `time_off_requests` (staff_id, start/end date, type `pto | sick | personal | unpaid | other`, status, note, decided by/at). **0 rows.** B5 approves it in Needs you.
- **The board's Clients view** shows host-home clients as "With host · not scheduled" (B3). Home shifts with `team_id` and no client exist since B3. Open shifts, offers and escalation (B3–B5) all work on them.
- **Nothing records a host being away** today.

## 3. The change
**A host's days away are the host's time off** *(question 1)*, recorded two ways:
- **The admin records it:** "**Host away…**" on a host-home client's row (Clients view) and on the host home's Settings page. Days, plus an optional note ("Family wedding"). It saves an **approved** time-off row for the host, of type **Host away**.
- **The host asks for it:** the host's own time-off request (My Schedule), approved in Needs you as today. Any approved time off for a host home's lead counts as host away.
- If the home has no host set, "Host away…" shows **Set the host first** with a link.

**Needs you › "Host away" row** (one per host away period with uncovered days), e.g. "Tom and Ana Ruiz away Fri–Sat · Elena V., Marcus D." with:
- **Add coverage shifts** *(question 3)*: for each day away, two home shifts at the host home, **8a–8p and 8p–8a**, covering every resident (one staff for the home). They're open, offered to staff assigned to those residents, and go through the rule engine. Code: *(question 4)*. Escalation starts on them like any open shift inside the urgent window.
- **They'll stay somewhere else:** records that on the time off; nothing to schedule.
- Once coverage is added, the row shows "N of M coverage shifts filled" with **Find staff** until they're all filled, then it leaves.

**Board, Clients view:** on host-away days, host-home clients show **"Host away · no coverage"** (red, opens Needs you), **"Host away · coverage open"** (amber), **"Host away · covered"** (grey), or **"Host away · staying elsewhere"** (grey). Coverage shifts appear as normal chips.

**Ending early / changing dates:** editing the host's time off updates the row. Coverage shifts outside the new dates are listed with **Cancel these** (kept on record).

## 4. Behavior table
| Label | On click | Disabled or hidden when | User sees after |
|---|---|---|---|
| Host away… (client row / home Settings page) | Dialog: days, note | "Set the host first" when the home has no host; hidden without `scheduling` edit | "Saved. It's in Needs you until coverage is set." |
| Needs you › Add coverage shifts | Creates 2 open home shifts per day; offers them | Hidden once coverage exists | "Added N coverage shifts and offered them" |
| Needs you › They'll stay somewhere else | Records it on the time off | — | Row leaves; cells read "staying elsewhere" |
| Needs you › Find staff | B3 Find staff on the first open coverage shift | Shown while any coverage shift is open | Ranked list |
| Clients view › "Host away · …" cell | Opens the Needs you row | — | Needs you |
| Cancel these (dates changed) | Cancels coverage shifts outside the new dates | Shown only when there are some | "Cancelled N shifts (kept on record)" |

## 5. Data
- **Host away = `time_off_requests` for the home's lead.** No new table.
- **One new type value**, `host_away`, so the admin's record reads plainly *(question 6)*.
- **One new column, `coverage`** (`shifts` | `elsewhere` | null). Reason: it records how the host's absence was handled; nothing else holds that.
- **Coverage shifts** are ordinary home shifts (`team_id` = the host home, no client), marked by their note ("Host away coverage"), so no new column on shifts.
- RLS is unchanged. Time off is already readable and writable by schedulers; the host reads their own.

## 6. Delete
Nothing. This is new.

## 7. Done when (Dane on the Vercel preview)
1. Harper Host Home has no host: **Host away…** says "Set the host first". Set a host, then record Fri–Sat away. Needs you shows the Host away row.
2. **Add coverage shifts** → 4 open shifts (2 per day) at the home, offered. The client's cells read "Host away · coverage open".
3. Assign both shifts for Friday → Friday reads "covered"; the row shows "2 of 4 filled".
4. On another away period, **They'll stay somewhere else** → the row leaves and the cells read "staying elsewhere".
5. As the host, request time off → approve it in Needs you → it becomes a Host away row.

## 8. Out of scope
- **Billing of host-away days** *(question 5)*: whether the HHS day bills when the host is away is decided in notes review (B16).
- The phone screens (B12–B14).

## Questions for Dane
1. **Host away = the host's time off** (the host is a team member), with no new table? *Recommended: yes.*
2. **Both ways count:** the admin records it ("Host away…", saved as approved), or the host requests time off and it's approved? *Recommended: yes.*
3. **Coverage shifts:** two per day (8a–8p and 8p–8a), one staff covering every resident of the home? *Recommended: yes, as in the demo.*
4. **Which code do coverage shifts carry?** Options: **HHS** (an agency staff visit into the host home; time for payroll and evidence, no EVV), or a **respite code** if True North bills host-away coverage as respite. *I don't know how True North bills these days; tell me which.*
5. **Billing of host-away days** is decided later in notes review (B16), not here? *Recommended: yes.*
6. **A "Host away" time-off type** (alongside PTO, sick, personal, unpaid, other)? *Recommended: yes.*
