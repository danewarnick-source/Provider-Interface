// Host away → coverage (B7b). Pure: no I/O. A host home's host is its lead
// (teams.manager_id) and is never scheduled; any APPROVED time off for that
// lead is the host being away (an admin's "Host away…" saves it as type
// host_away; the host's own request approved in Needs you counts the same).
// While the host is away every resident needs agency staff, or is recorded as
// staying somewhere else (time_off_requests.coverage = 'elsewhere').
// Coverage shifts are ordinary home shifts at the host home (team_id, no
// client), code HHS, marked by their note. Used by the Needs you rows
// (needs-host-away.ts), the board's Clients view, and the coverage server
// (host-away.server.ts).
import { timesOn } from "./board-model.ts";
import { addDaysKey, dayKey } from "./time.ts";

/** The note that marks a coverage shift (no new column on shifts). */
export const COVERAGE_NOTE = "Host away coverage";
/** Coverage shifts bill as an agency staff visit into the host home (Dane, Dec 10). */
export const COVERAGE_CODE = "HHS";
/** Two shifts a day: 8a–8p and 8p–8a (Denver). */
export const COVERAGE_TIMES = [
  ["08:00", "20:00"],
  ["20:00", "08:00"],
] as const;

export type AwayTimeOff = {
  id: string;
  staff_id: string;
  start_date: string;
  end_date: string;
  status: string;
  coverage: string | null;
  note?: string | null;
};
export type AwayHome = { id: string; team_type: string | null; manager_id?: string | null };
export type AwayShift = {
  id: string;
  team_id: string | null;
  staff_id: string | null;
  starts_at: string;
  status: string;
  notes: string | null;
};

/** none = nothing set up; open = coverage shifts, some without a person; covered; elsewhere. */
export type AwayState = "none" | "open" | "covered" | "elsewhere";
export type AwayDay = { day: string; state: AwayState; open: string[]; filled: string[] };

export const isCoverageShift = (s: Pick<AwayShift, "notes">) =>
  !!s.notes?.startsWith(COVERAGE_NOTE);

const live = (s: Pick<AwayShift, "status">) => s.status !== "cancelled";

/** Every calendar day of a time off, first to last. */
export function awayDays(t: Pick<AwayTimeOff, "start_date" | "end_date">): string[] {
  const out: string[] = [];
  for (let d = t.start_date; d <= t.end_date; d = addDaysKey(d, 1)) out.push(d);
  return out;
}

/** The host homes this time off makes "host away": approved, and its person leads a host home. */
export function awayHomes<H extends AwayHome>(
  t: Pick<AwayTimeOff, "staff_id" | "status">,
  homes: readonly H[],
): H[] {
  if (t.status !== "approved") return [];
  return homes.filter((h) => h.team_type === "host_home" && h.manager_id === t.staff_id);
}

/**
 * Each day of the host's time off: staying elsewhere (recorded on the time
 * off), no coverage, coverage open (a coverage shift without a person), or
 * covered. `shifts` are the home's shifts; only live coverage shifts that
 * start on the day count. No residents → nothing to cover ([]).
 */
export function hostAwayStatus(
  timeOff: AwayTimeOff,
  residents: readonly string[],
  shifts: readonly AwayShift[],
): AwayDay[] {
  if (!residents.length) return [];
  const cover = shifts.filter((s) => isCoverageShift(s) && live(s));
  return awayDays(timeOff).map((day) => {
    const on = cover.filter((s) => dayKey(s.starts_at) === day);
    const open = on.filter((s) => !s.staff_id).map((s) => s.id);
    const filled = on.filter((s) => s.staff_id).map((s) => s.id);
    const state: AwayState =
      timeOff.coverage === "elsewhere"
        ? "elsewhere"
        : !on.length
          ? "none"
          : open.length
            ? "open"
            : "covered";
    return { day, state, open, filled };
  });
}

/** The state of one day for a client cell, or null when the host isn't away then. */
export function awayStateOn(
  day: string,
  home: AwayHome,
  timeOff: readonly AwayTimeOff[],
  residents: readonly string[],
  shifts: readonly AwayShift[],
): AwayState | null {
  const t = timeOff.find(
    (x) => awayHomes(x, [home]).length && x.start_date <= day && day <= x.end_date,
  );
  if (!t) return null;
  const mine = shifts.filter((s) => s.team_id === home.id);
  return (
    hostAwayStatus({ ...t, start_date: day, end_date: day }, residents, mine)[0]?.state ?? null
  );
}

/** The coverage shifts to add: two open HHS home shifts per day, no client, no person. */
export function planCoverageShifts(days: readonly string[], home: Pick<AwayHome, "id">) {
  return days.flatMap((day) =>
    COVERAGE_TIMES.map(([start, end]) => ({
      ...timesOn(day, start, end),
      team_id: home.id,
      client_id: null,
      staff_id: null,
      service_code: COVERAGE_CODE,
      shift_type: "hourly",
      status: "open",
      published: false,
      open_spots: 1,
      parent_shift_id: null,
      notes: COVERAGE_NOTE,
    })),
  );
}

/**
 * Live coverage shifts at a home that start on a day none of the host's
 * approved time off covers any more (dates changed or ended early), from
 * `today` on. Earlier ones are history and stay as they are.
 */
export function coverageOutside(
  home: AwayHome,
  timeOff: readonly AwayTimeOff[],
  shifts: readonly AwayShift[],
  today: string,
): AwayShift[] {
  const periods = timeOff.filter((t) => awayHomes(t, [home]).length);
  return shifts.filter((s) => {
    if (s.team_id !== home.id || !isCoverageShift(s) || !live(s)) return false;
    const day = dayKey(s.starts_at);
    return day >= today && !periods.some((t) => t.start_date <= day && day <= t.end_date);
  });
}
