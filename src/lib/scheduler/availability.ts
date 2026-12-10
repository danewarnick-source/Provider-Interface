// A team member's standing availability (B13, staff_availability): days of the
// week they can't work, every other weekend off (from a Saturday), and the most
// hours they want a week. Pure. Read by the rule engine's availability rule
// (rules-warn.ts: warn-only), the board's grey "Unavailable" / "Off weekend"
// chips (board-rows.tsx) and the phone's editor (Requests › Availability).
// Days are Denver YYYY-MM-DD; weekdays 0 = Sunday … 6 = Saturday.
import { addDaysKey, daysBetween, weekdayOf } from "./time.ts";

export type Availability = {
  unavailableWeekdays: readonly number[];
  /** A Saturday; that weekend and every other one after it is off. */
  offWeekendStart: string | null;
  maxHoursWeek: number | null;
};

export const NO_AVAILABILITY: Availability = {
  unavailableWeekdays: [],
  offWeekendStart: null,
  maxHoursWeek: null,
};

export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
export const WEEKDAY_LONG = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

/** The DB row as the app reads it. */
export function availabilityOf(row: {
  unavailable_weekdays: readonly number[] | null;
  off_weekend_start: string | null;
  max_hours_week: number | string | null;
}): Availability {
  const max = row.max_hours_week == null ? null : Number(row.max_hours_week);
  return {
    unavailableWeekdays: [...new Set(row.unavailable_weekdays ?? [])]
      .filter((d) => d >= 0 && d <= 6)
      .sort(),
    offWeekendStart: row.off_weekend_start,
    maxHoursWeek: max != null && Number.isFinite(max) && max > 0 ? max : null,
  };
}

/** Is this day in one of their off weekends (the start Saturday, its Sunday, then every 14 days)? */
export function isOffWeekend(a: Availability, day: string): boolean {
  if (!a.offWeekendStart) return false;
  const wd = weekdayOf(day);
  if (wd !== 6 && wd !== 0) return false;
  const saturday = wd === 6 ? day : addDaysKey(day, -1);
  const n = daysBetween(a.offWeekendStart, saturday);
  return n >= 0 && n % 14 === 0;
}

/** Why the day is off for them: a weekday they marked, their off weekend, or null. */
export function unavailableReason(a: Availability, day: string): "weekday" | "weekend" | null {
  if (a.unavailableWeekdays.includes(weekdayOf(day))) return "weekday";
  return isOffWeekend(a, day) ? "weekend" : null;
}

/** The board's grey chips for a person's day. */
export function availabilityChips(a: Availability, day: string): { title: string; sub: string }[] {
  const out: { title: string; sub: string }[] = [];
  const wd = weekdayOf(day);
  if (a.unavailableWeekdays.includes(wd))
    out.push({ title: "Unavailable", sub: `Every ${WEEKDAY_SHORT[wd]}` });
  if (isOffWeekend(a, day)) out.push({ title: "Off weekend", sub: "Every other weekend" });
  return out;
}

/** The rule engine's line for a shift on an unavailable day, or null. */
export function unavailableLine(a: Availability, day: string, first: string): string | null {
  const why = unavailableReason(a, day);
  if (why === "weekday") return `${first} marked ${WEEKDAY_LONG[weekdayOf(day)]}s unavailable`;
  if (why === "weekend") return `${first} has this weekend off (every other weekend)`;
  return null;
}

/** The rule engine's line when a week's hours pass the most they asked for, or null. */
export function overMaxLine(a: Availability, weekHours: number, first: string): string | null {
  if (a.maxHoursWeek == null || weekHours <= a.maxHoursWeek) return null;
  const h = Math.round(weekHours * 100) / 100;
  return `${first} asked for at most ${a.maxHoursWeek} h a week; this makes ${h} h`;
}

/** The next Saturday on or after `today` (the editor's "starting this weekend"). */
export function nextSaturday(today: string): string {
  return addDaysKey(today, (6 - weekdayOf(today) + 7) % 7);
}

/** Why the editor's values can't be saved, or null. */
export function availabilityProblem(a: Availability): string | null {
  if (a.unavailableWeekdays.some((d) => !Number.isInteger(d) || d < 0 || d > 6))
    return "Pick days from the list.";
  if (a.offWeekendStart && weekdayOf(a.offWeekendStart) !== 6)
    return "Off weekends start on a Saturday.";
  if (a.maxHoursWeek != null && !(a.maxHoursWeek > 0 && a.maxHoursWeek <= 168))
    return "Most hours a week is between 1 and 168.";
  if (a.unavailableWeekdays.length === 7) return "Leave at least one day you can work.";
  return null;
}

/** "Every Tue, Thu · every other weekend · up to 32 h a week", or "Any day". */
export function availabilitySummary(a: Availability): string {
  const parts = [
    a.unavailableWeekdays.length
      ? `Off every ${a.unavailableWeekdays.map((d) => WEEKDAY_SHORT[d]).join(", ")}`
      : null,
    a.offWeekendStart ? "every other weekend off" : null,
    a.maxHoursWeek != null ? `up to ${a.maxHoursWeek} h a week` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "Any day, no hours limit";
}
