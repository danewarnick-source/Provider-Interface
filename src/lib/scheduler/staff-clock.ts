/**
 * My Schedule's "Not with a client" clock: its labels, and that it can't start
 * while any punch is open (general-clock-section.tsx). pickShiftForClockIn
 * picks the scheduled shift a clock-in belongs to (workspace code prefill and
 * the clock-in rule check, so a punch links to the same shift the screen shows).
 */

export const SCHEDULE_NON_CLIENT_SECTION = "Not with a client";
export const SCHEDULE_NON_CLIENT_CLOCK_IN_TITLE = "Clock in";
export const SCHEDULE_NON_CLIENT_HELPER =
  "Working, but not at a client's home.";

/** Extra non-client card may start a punch only when nothing is already open. */
export function scheduleNonClientClockInAllowed(hasOpenPunch: boolean): boolean {
  return !hasOpenPunch;
}

/** The shift a clock-in at `now` belongs to: under way, else next today, else today's first. */
export function pickShiftForClockIn<T extends { starts_at: string; ends_at: string }>(shifts: readonly T[], now: Date): T | null {
  const t = now.getTime();
  const sorted = [...shifts].sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at));
  return sorted.find((s) => +new Date(s.starts_at) <= t && +new Date(s.ends_at) >= t)
    ?? sorted.find((s) => +new Date(s.starts_at) >= t)
    ?? sorted[0]
    ?? null;
}
