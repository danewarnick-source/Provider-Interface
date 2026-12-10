// A team member's own punches on My Schedule › Me (B13). Pure: which punches
// they may send a fix for, the checks on a fix or a missed punch they add,
// and the line each punch shows. The status pill is Scheduler › Time's
// (time-punches.ts punchPills), so the lead and the team member read the same
// words. Used by components/scheduler/phone/my-punches.tsx and the staff
// server calls (my-punches.functions.ts). A fix or missed punch always waits
// for the lead (Dane, Dec 10); the original punch is never changed.
import { fmtClock } from "./board-model.ts";
import { isStaleOpenPunch } from "./open-punch.ts";
import {
  countedTimes,
  punchHours,
  punchPills,
  punchProblem,
  type PunchPill,
  type TimePunch,
} from "./time-punches.ts";

/** How far back Me lists punches. */
export const MY_PUNCH_DAYS = 30;

export type MyPunch = Pick<
  TimePunch,
  | "id"
  | "client_id"
  | "service_type_code"
  | "scheduled_shift_id"
  | "clock_in_timestamp"
  | "clock_out_timestamp"
  | "corrected_clock_in"
  | "corrected_clock_out"
  | "review_status"
  | "review_note"
  | "is_edited_by_admin"
  | "shift_entry_type"
  | "override_reason"
  | "edit_reason"
>;

const asTime = (p: MyPunch): TimePunch => ({
  staff_id: "",
  reviewed_by: null,
  reviewed_at: null,
  edited_by: null,
  edited_at: null,
  edited_by_admin_name: null,
  edit_audit_history_log: null,
  ...p,
});

/** Why "Fix it" is off for this punch, or null. */
export function fixBlocked(p: MyPunch, now: Date): string | null {
  const st = (p.review_status ?? "").toLowerCase();
  if (st === "needs_review") return "A fix is already waiting for your lead.";
  if (p.is_edited_by_admin && st === "approved") return "Your lead already fixed this punch.";
  if (!p.clock_out_timestamp && !isStaleOpenPunch(p.clock_in_timestamp, now))
    return "You're still clocked in. Clock out first.";
  return null;
}

/** Why these times and reason can't be sent, or null. */
export function myPunchProblem(
  inIso: string | null,
  outIso: string | null,
  reason: string,
  now: Date,
): string | null {
  const base = punchProblem(inIso, outIso, reason);
  if (base) return base;
  if (new Date(outIso!).getTime() > now.getTime()) return "The clock-out can't be in the future.";
  return null;
}

/** The main status pill (Fix waiting, Asked for more detail, On shift, Missing clock-out, Approved). */
export function myPunchPill(p: MyPunch, now: Date): PunchPill {
  return punchPills(asTime(p), null, now)[0]!;
}

/** "8a – 4p", with a waiting fix after it: "8a – 4p · fix sent: 8a – 5p". */
export function myPunchTimes(p: MyPunch): string {
  const t = countedTimes(asTime(p));
  const span = `${fmtClock(t.in)} – ${t.out ? fmtClock(t.out) : "no clock-out"}`;
  const st = (p.review_status ?? "").toLowerCase();
  if (st !== "needs_review" || !p.corrected_clock_in || !p.corrected_clock_out) return span;
  return `${span} · fix sent: ${fmtClock(p.corrected_clock_in)} – ${fmtClock(p.corrected_clock_out)}`;
}

/** Hours for the row (Time's rule: quarter-hour codes round the punch), or null while open. */
export const myPunchHours = (p: MyPunch): number | null => punchHours(asTime(p));
