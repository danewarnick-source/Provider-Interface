// The team member phone (B12, My Schedule; the Requests and Me tabs are B13):
// which shift Today shows, which buttons a shift gets, who else is on, the
// open-shift pay estimate, the call-out reasons, the card alert line and the
// on-this-phone "Pass" list.
// Pure. Called by components/scheduler/phone/* and phone.functions.ts; the
// "can this shift exist?" rules stay in rules.ts.
import { addDaysKey, daysBetween, parseLocalDate, weekdayOf } from "./time.ts";

export type PhoneTab = "today" | "schedule" | "open" | "requests" | "me";
export const PHONE_TABS: ReadonlyArray<{ key: PhoneTab; label: string }> = [
  { key: "today", label: "Today" },
  { key: "schedule", label: "Schedule" },
  { key: "open", label: "Open shifts" },
  { key: "requests", label: "Requests" },
  { key: "me", label: "Me" },
];

/** The tab in the URL; anything unknown is Today. */
export function phoneTab(v: unknown): PhoneTab {
  return v === "schedule" || v === "open" || v === "requests" || v === "me" ? v : "today";
}

/** One of the team member's own published shifts, as the phone shows it. */
export type MyShift = {
  id: string;
  client_id: string | null;
  team_id: string | null;
  service_code: string | null;
  starts_at: string;
  ends_at: string;
  status: string;
  published: boolean;
  confirmed_at: string | null;
  /** An open call-out of theirs exists for it. */
  called_out: boolean;
  /** Client's name (1:1 or client shift), else null. */
  client_name: string | null;
  /** The home: the shift's own, else the client's. */
  home_name: string | null;
  is_host_home: boolean;
};

/** Clock in shows this long before the start (the punch pad's own rules still apply). */
export const CLOCK_IN_LEAD_MIN = 30;

const t = (iso: string) => new Date(iso).getTime();

/** "Maple House · 1:1 with Sam" for a home shift naming its client; the home; else the client. */
export function placeLine(s: Pick<MyShift, "team_id" | "client_name" | "home_name">): string {
  if (s.team_id && s.home_name) {
    const first = (s.client_name ?? "").trim().split(/\s+/)[0];
    return first ? `${s.home_name} · 1:1 with ${first}` : s.home_name;
  }
  return s.client_name || s.home_name || "Shift";
}

/** Today's card: the shift under way (from 30 min before), else the next one. */
export function pickTodayShift<S extends Pick<MyShift, "starts_at" | "ends_at" | "status">>(
  shifts: readonly S[],
  now: Date,
): { shift: S; underWay: boolean } | null {
  const n = now.getTime();
  const live = shifts
    .filter((s) => s.status !== "cancelled")
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const cur = live.find(
    (s) => t(s.starts_at) - CLOCK_IN_LEAD_MIN * 60_000 <= n && t(s.ends_at) > n,
  );
  if (cur) return { shift: cur, underWay: true };
  const next = live.find((s) => t(s.starts_at) > n);
  return next ? { shift: next, underWay: false } : null;
}

export type ShiftButtons = {
  confirm: boolean;
  clockIn: boolean;
  cantMakeIt: boolean;
  details: boolean;
};

/**
 * Which buttons a shift shows. Confirm: published, not confirmed, not over.
 * Clock in: from 30 min before until the end, with a client to punch for or
 * a home (a home shift, B14). Can't make it: not clocked in, not called out,
 * not over. Details: the client's shift page, or the Home shift page.
 */
export function shiftButtons(
  s: Pick<
    MyShift,
    | "client_id"
    | "team_id"
    | "service_code"
    | "starts_at"
    | "ends_at"
    | "published"
    | "confirmed_at"
    | "called_out"
  >,
  opts: { now: Date; clockedIn: boolean },
): ShiftButtons {
  const n = opts.now.getTime();
  const over = t(s.ends_at) <= n;
  const inWindow = t(s.starts_at) - CLOCK_IN_LEAD_MIN * 60_000 <= n && !over;
  return {
    confirm: s.published && !s.confirmed_at && !s.called_out && !over,
    clockIn:
      (!!s.client_id || !!s.team_id) &&
      !!(s.service_code ?? "").trim() &&
      inWindow &&
      !opts.clockedIn &&
      !s.called_out,
    cantMakeIt: !opts.clockedIn && !s.called_out && !over,
    details: !!s.client_id || !!s.team_id,
  };
}

/** Ids Confirm all confirms: every shift whose Confirm button shows. */
export function toConfirm(shifts: readonly MyShift[], now: Date): string[] {
  return shifts.filter((s) => shiftButtons(s, { now, clockedIn: false }).confirm).map((s) => s.id);
}

export type CoworkerShift = {
  id: string;
  staff_id: string | null;
  team_id: string | null;
  client_id: string | null;
  starts_at: string;
  ends_at: string;
  status: string;
  published: boolean;
};
export type AlsoOn = { firstName: string; startsAt: string; endsAt: string };

/**
 * Who else is on: other people's published shifts at the same home or with the
 * same client whose time overlaps (back-to-back is not overlap). First names
 * and times only.
 */
export function othersOn(
  mine: Pick<CoworkerShift, "id" | "staff_id" | "team_id" | "client_id" | "starts_at" | "ends_at">,
  shifts: readonly CoworkerShift[],
  names: Readonly<Record<string, string>>,
): AlsoOn[] {
  return shifts
    .filter(
      (s) =>
        s.id !== mine.id &&
        !!s.staff_id &&
        s.staff_id !== mine.staff_id &&
        s.published &&
        s.status !== "cancelled" &&
        ((!!mine.team_id && s.team_id === mine.team_id) ||
          (!!mine.client_id && s.client_id === mine.client_id)) &&
        t(s.starts_at) < t(mine.ends_at) &&
        t(mine.starts_at) < t(s.ends_at),
    )
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    .map((s) => ({
      firstName: (names[s.staff_id!] ?? "").trim().split(/\s+/)[0] || "A coworker",
      startsAt: s.starts_at,
      endsAt: s.ends_at,
    }));
}

/** Hours between start and end, to two decimals. */
export function hoursBetween(s: { starts_at: string; ends_at: string }): number {
  return Math.round((Math.max(0, t(s.ends_at) - t(s.starts_at)) / 3_600_000) * 100) / 100;
}

/** Their hourly rate × hours, whole dollars, before overtime or differentials. Null with no rate. */
export function payEstimate(
  hourlyRate: number | null | undefined,
  s: { starts_at: string; ends_at: string },
): number | null {
  if (hourlyRate == null || !Number.isFinite(hourlyRate) || hourlyRate <= 0) return null;
  return Math.round(hourlyRate * hoursBetween(s));
}

export const CALLOUT_REASONS = ["Sick", "Family emergency", "Car trouble", "Other"] as const;
export type CalloutReason = (typeof CALLOUT_REASONS)[number];

/** The call-out reason saved on shift_callouts: the chip, then the note. */
export function calloutReasonText(reason: CalloutReason, note: string): string {
  const n = note.trim();
  return n ? `${reason}: ${n}` : reason;
}

/** "Oct 22, 2026" for a calendar day. */
export function fmtDay(ymd: string): string {
  return parseLocalDate(ymd).toLocaleDateString("en-US", {
    timeZone: "America/Denver",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** "CPR expires Nov 20, 2026 · in 9 days" or "CPR expired Nov 1, 2026". */
export function cardAlertLine(c: { label: string; expiresOn: string }, today: string): string {
  const days = daysBetween(today, c.expiresOn);
  if (days < 0) return `${c.label} expired ${fmtDay(c.expiresOn)}`;
  const when = days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
  return `${c.label} expires ${fmtDay(c.expiresOn)} · ${when}`;
}

/** Month view cells: leading blanks (null) so day 1 lands on its weekday, then each day. */
export function monthCells(anyDay: string): Array<string | null> {
  const first = `${anyDay.slice(0, 7)}-01`;
  const days: string[] = [];
  for (let d = first; d.slice(0, 7) === first.slice(0, 7); d = addDaysKey(d, 1)) days.push(d);
  return [...Array.from({ length: weekdayOf(first) }, () => null), ...days];
}

type KeyStore = Pick<Storage, "getItem" | "setItem"> | undefined;
const passKey = (userId: string) => `hive.openShifts.passed:${userId}`;

/** Open shifts this person passed on, on this device only. Empty when storage is blocked. */
export function readPassed(store: KeyStore, userId: string): string[] {
  try {
    const v = JSON.parse(store?.getItem(passKey(userId)) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Adds a shift to the passed list (kept to the last 200). Silently does nothing when storage is blocked. */
export function addPassed(store: KeyStore, userId: string, shiftId: string): string[] {
  const next = [...readPassed(store, userId).filter((x) => x !== shiftId), shiftId].slice(-200);
  try {
    store?.setItem(passKey(userId), JSON.stringify(next));
  } catch {
    // Private mode or blocked storage: the shift stays hidden until the page reloads.
  }
  return next;
}
