# B16 + B17 plan: Review notes and the Daily note

Status: **approved Dec 11, 2026, yes to all 5. Built Dec 11 (branch claude/busy-cray-w323d6; see PROGRESS.md).** Applied: `20261211003849_notes_daily_note_reviews`. Spec: `docs/demos/daily-notes.html` › Office › Review notes, Daily note. Step text: PART-B.md › B16, B17. **Cut:** day programs, vans, DSG, the house log (so the van groups, the program log, the van record and the "missing start time" test don't apply).

## 1. Job
By noon, the home's lead checks yesterday's notes without opening each one. They read one note per client per day, send back what's thin, and approve it.

## 2. What's there today
- **Daily Logs** (`/dashboard/daily-logs`, 1,331 lines) does three jobs at once:
  - **The office queue:** every note in the agency, approve / deny. It isn't split by home, and scoped admins see nothing.
  - **The host's writing screen:** host-home (HHS) daily note, missing days, returned notes. The HHS hub is the fuller writer (meds, incident check, signature).
  - **It now also lists B14's home-shift entries** one by one.
  - **Live bug:** writing a note on this page fails today. It saves a column the live database doesn't have.
- **Host-home billing check** (`hhs_daily_records_v`): a day bills when it's marked Present **and** any note exists.
  - **Known defect:** saving a host's daily note in the HHS hub also marks the day Present, signed "DN". **The host never really confirms the overnight.**
- **Codes in use at TNS:** HHS (9 clients), RHS (3). No RP5.
- **Contract fields for a daily note:**
  - RHS §21.3(9) and HHS §11.3(10): the person, the date, the code, the staff name(s), a written daily summary.
  - An absence day needs a reason (§21.3(3)).
  - (§7.3(6) in the demo is the day-program clause, which is cut.)
- **Homes have a lead** (`teams.manager_id`); there's no separate "site lead".
- **Nectar** already drafts progress summaries through Bedrock with a "never invent" check. We reuse that path.

## 3. The change
### Review notes (replaces Daily Logs at the same address)
- **Day tabs:** Yesterday "due noon" · Today "still open".
- **One table per home** the viewer can see: Client · Code · Written by · Entries · Status · **Open**.
  - Status is one of: **Ready** · **Missing info** · **Sent back** · **Approved** · **Day still open** · **Absent**.
- **Approve N ready** per home approves only the Ready ones.
- **Who sees a home:** owners, agency-wide admins, and managers assigned to that home (the home's lead is assigned automatically). Needs Documentation view; approving needs Documentation edit.
- **Status is worked out by one lib function:**
  - **RHS:**
    - every home shift that day clocked out → the day is closed;
    - entries from every staff member that day;
    - Absent = an absence day.
  - **HHS:**
    - the host's note;
    - the overnight confirmed *(question 2)*;
    - host-away days per *(question 3)*.

### The daily note (B17), opened from Review notes and from the client's Activity & notes
- **How Riley was supported:**
  - **RHS:** Nectar combines every entry that day (goal boxes, other support, group activities, from every staff member) into one summary, **marked "Draft by Nectar"**. **Edit** saves the lead's version; the entries never change *(question 4)*.
  - **HHS:** the host's note is the summary.
- **Entries in time order,** each with **Send back to Sara** (reason chips or your own). It reaches Sara's phone "Sent back to you" (B14). For hosts, it's the same card on their phone.
- **Contract check:** person · date · code · staff name(s) · written summary · absence reason if absent, each ✓ or !.
- **Approve as Rosa** shows only when every check passes and there's at least one entry. Approving locks the note and its entries. A later change is an **amendment** (reason required, the original kept) *(question 5)*.

### Staff side
Daily Logs leaves the staff nav *(question 1)*:
- hosts write in the HHS hub, as most already do;
- their sent-back and missing-day lists move to Today on the phone.

## 4. Behavior table
| Label | On click | Disabled or hidden when | User sees after |
|---|---|---|---|
| Yesterday / Today | Switches day (URL) | — | That day's tables |
| Approve N ready | Approves only Ready notes at that home | N = 0, or no Documentation edit | "N notes approved" |
| Open | Opens the daily note | — | Daily note |
| Draft summary (RHS) | Nectar drafts from the entries | No entries | Draft, marked "Draft by Nectar" |
| Edit summary | Lead edits and saves | After approval (use Amend) | "Saved · entries unchanged" |
| Send back to … | Reason → entry goes back to its writer | Approved | "Sent back to Sara"; leaves Ready |
| Approve as … | Approves and locks | Any check !, or no entries | "Approved" |
| Amend | Reason + new text; the original kept | Not approved | "Amendment saved" |
| Confirm overnight (host, HHS hub) | Marks the night stayed *(q2)* | — | Day shows overnight ✓ |

## 5. Data
- **New table `daily_note_reviews`:** one row per client, per day, per code. It holds:
  - Nectar's draft and what it was drawn from;
  - the lead's summary;
  - who approved it and when;
  - amendments (each with who, when, reason and the earlier text).
  *Reason: no table holds a per-client-per-day review; `daily_logs` holds the entries.*
- **Approving also marks that day's entries approved,** so everything that reads approved notes keeps working (progress summaries, audits).
- **Overnight** = the existing host-home attendance mark (Present), now set only by the host's own tap *(q2)*.
- No change to billing math (Finances rebuild).

## 6. Delete
- `src/routes/dashboard.daily-logs.tsx` (1,331 lines) and its live-broken insert; the route address becomes Review notes.
- Its links are repointed (nav, staff tabs, home page "Fix now", pay-period card, team-member overview, Nectar help/guide/tour, the B14 fixed-note notice).
- `saveDailyRecord`'s automatic "Present · DN" mark *(q2)*.
- `daily-log-missing*` stays (it feeds the phone's missing-days card).

## 7. Done when (Dane on the preview)
1. Review notes shows yesterday per home; a scoped manager sees only their homes.
2. Riley's RHS day combines Sara's and Johnny's entries; Nectar's draft is marked and lists both as staff.
3. Edit summary keeps the entries unchanged.
4. Send back removes the note from Ready and shows on Sara's phone.
5. **Approve N ready** approves only Ready notes; a note with no entries can't be approved.
6. Approve locks the note; a later change needs **Amend** with a reason.
7. A host note without the overnight confirmed shows **Missing info**.
8. The old Daily Logs page is gone and every link lands on Review notes.

## 8. Out of scope
Billing math and invoices (Finances), progress summaries, day programs and vans (cut).

## Questions for Dane
1. **Delete the Daily Logs page entirely.**
   - Leads review in Review notes.
   - Hosts write their daily note in the HHS hub (where most already do; writing on Daily Logs is broken today).
   - Their "sent back" and "missing days" lists move to Today on their phone.
   *Recommended: yes.*
2. **Fix the host-home overnight defect.** Writing the daily note will no longer mark the day Present on its own. The host taps **"[Name] stayed here overnight"** (in the daily note, before saving). No overnight = the day shows Missing info and won't bill. This is a known defect on your list. *Recommended: yes, fix it now.*
3. **Host-away days (from B7b):** when the host is away and agency staff cover the person **in the host home**, does that day still bill HHS (with the staff's note and the overnight confirmed by the covering staff)? When the person stays **somewhere else**, the day doesn't bill HHS. *Recommended: covered in the home = still HHS; elsewhere = not HHS. Tell me if DSPD says otherwise.*
4. **Nectar writes the first draft of a staffed-home (RHS) day's summary** from the staff entries, clearly marked "Draft by Nectar". The lead reads, edits if needed, and approves. Nectar never adds anything not in the entries. The lead can also skip Nectar and write it. *Recommended: yes.*
5. **Approving locks the note.** After approval nothing is edited. A correction is an **amendment** with a reason, and the original stays on record (what auditors expect). *Recommended: yes.*
