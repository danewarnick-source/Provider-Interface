# B20 — Removals

Status: **approved Dec 11 and built.** Dane: delete the drafts; no awake-overnight step for SLH/SLN; don't build van transport; add the database lock.

PART-B listed what B20 drops. Checked against the live DB and the code on Dec 11:

| Item from PART-B | Live today | Still used? | Plan |
|---|---|---|---|
| `scheduled_shifts.job_code`, `location_id`, `is_recurring`, `recurrence_*` | already dropped (Nov 18, Nov 19) | — | nothing to do |
| `locations` | already dropped (Nov 18) | — | nothing to do |
| `scheduled_shifts.code_id` | 21 rows, every one also has `service_code` | only the old shift page (`dashboard.shift.$shiftId.tsx`) reads it for the code label | **Drop.** Shift page reads `service_code`; the column drops in Phase B after merge |
| `scheduled_shifts.claim_requested_by` | 0 rows set | yes: B5 "who asked" for open-shift claims, the claim function and the update policy | **Keep** (B5 replaced nothing here; it is the claim) |
| `scheduled_shifts.is_awake_overnight` | 0 rows set | billing readiness reads it for SLH/SLN overnights | **Keep for now** (nothing replaced it; see Q2) |
| `location_coverage_requirements` | live, keyed by `team_id` | yes: Settings › Homes staffing needs | **Keep** (it is the replacement) |
| `day_program_transport` | 0 rows | the MTP billing view `day_program_billable_v`, two staff-duty readers | **Keep** until vans (B8/B15) are built (see Q3) |
| Never-published SLH drafts | 198 SLH/SLN drafts, 1 client, 1 staff, all made Aug 31 in one import, dated Aug 2026 – Dec 2027; no punches, notes, swaps, call-outs or changes attached | they show on the board as drafts | **Delete** (Q1) |

Added (offered in #524):
- **Lock approved notes in the database.** A trigger on `daily_logs`: once `status = 'approved'`, only an admin path (service role) may change it, so nobody can edit their own approved note around the app. Amendments already go to `daily_note_reviews`.

## Behavior
| Who | Does | Sees |
|---|---|---|
| Scheduler | opens the board for the SLH client | no more 198 old drafts |
| Anyone | opens an old shift page | the code still shows (from `service_code`) |
| Staff | tries to change an approved note (any route) | refused by the database |

## DB
1. Now (safe with `main`): delete the 198 drafts (one statement, ids listed in the file); add the approved-note lock trigger.
2. Phase B after merge: `alter table scheduled_shifts drop column code_id` (and its FK). No `CASCADE`.

## Questions for Dane
1. Delete the 198 never-published SLH drafts? *Recommended: yes.* Nobody worked them and nothing is attached.
2. SLH/SLN awake-overnight confirmation was never built. Nothing ever fills `is_awake_overnight`, so the rule can't be met yet. Keep the column and make it a small follow-up step (staff confirm "I was awake" at clock-out)? *Recommended: yes.*
3. Keep `day_program_transport` (empty) until vans are built for a DSG agency? *Recommended: yes* (MTP billing is also still undecided).
4. Add the database lock on approved notes? *Recommended: yes.*
