// The words on My Schedule › Requests (B13). Pure: the shifts a time-off
// request would leave ("2 shifts need someone else: Tue 3p–11p Maple…"), the
// status pill of each request, and the coworker's swap ask line. Texts here
// are for the team member's own screen; notifications never name a client.
// Used by components/scheduler/phone/ (time-off-panel, give-swap-panel,
// swap-asks) and phone-requests.functions.ts.
import { fmtSpan } from "./board-model.ts";
import { dayKey, parseLocalDate } from "./time.ts";

export type RequestsSub = "off" | "avail" | "give";
export const REQUEST_SUBS: ReadonlyArray<{ key: RequestsSub; label: string }> = [
  { key: "off", label: "Time off" },
  { key: "avail", label: "Availability" },
  { key: "give", label: "Give away or swap" },
];
export const requestsSub = (v: unknown): RequestsSub => (v === "avail" || v === "give" ? v : "off");

export const TIME_OFF_TYPES = ["pto", "sick", "personal", "unpaid", "other"] as const;
export type TimeOffType = (typeof TIME_OFF_TYPES)[number];
export const TIME_OFF_LABEL: Record<TimeOffType | "host_away", string> = {
  pto: "PTO",
  sick: "Sick",
  personal: "Personal",
  unpaid: "Unpaid",
  other: "Other",
  host_away: "Host away",
};

export type AffectedShift = { starts_at: string; ends_at: string; place: string };

const weekday = (iso: string) =>
  parseLocalDate(dayKey(iso)).toLocaleDateString("en-US", {
    timeZone: "America/Denver",
    weekday: "short",
  });

/** "Tue 3p–11p Maple House". */
export const affectedLine = (s: AffectedShift) =>
  `${weekday(s.starts_at)} ${fmtSpan(s)} ${s.place}`.trim();

/** What the request would leave, said before sending. */
export function affectedSummary(shifts: readonly AffectedShift[]): string {
  if (!shifts.length) return "Nothing scheduled those days.";
  const n = shifts.length;
  const head = n === 1 ? "1 shift needs someone else" : `${n} shifts need someone else`;
  const list = shifts.slice(0, 3).map(affectedLine).join(", ");
  return `${head}: ${list}${n > 3 ? `, and ${n - 3} more` : ""}.`;
}

/** The toast after sending: "Sent · 2 shifts need someone else". */
export function timeOffSentText(n: number): string {
  if (!n) return "Sent to your lead";
  return `Sent · ${n} shift${n === 1 ? "" : "s"} need${n === 1 ? "s" : ""} someone else`;
}

/** Why the time-off form can't be sent, or null. */
export function timeOffProblem(from: string, to: string, today: string): string | null {
  if (!from || !to) return "Pick the first and last day.";
  if (to < from) return "The last day is before the first.";
  if (to < today) return "Those days are already past.";
  return null;
}

export type Tone = "ok" | "warn" | "na";
export type StatusPill = { label: string; tone: Tone };

export function timeOffPill(status: string): StatusPill {
  if (status === "approved") return { label: "Approved", tone: "ok" };
  if (status === "denied") return { label: "Not approved", tone: "na" };
  if (status === "cancelled") return { label: "Cancelled", tone: "na" };
  return { label: "Waiting", tone: "warn" };
}

export type SwapRow = {
  kind: string;
  status: string;
  partner_status: string;
  /** The coworker's first name, for a swap. */
  partner: string | null;
};

/** The status of one of their own give-aways or swaps. */
export function swapPill(r: SwapRow): StatusPill {
  if (r.status === "approved") return { label: "Done", tone: "ok" };
  if (r.status === "cancelled") return { label: "Cancelled", tone: "na" };
  if (r.status === "denied")
    return {
      label: r.kind === "swap" && r.partner_status === "declined" ? "Declined" : "Not approved",
      tone: "na",
    };
  if (r.kind === "give_away") return { label: "With your lead", tone: "warn" };
  if (r.partner_status === "accepted") return { label: "Waiting for your lead", tone: "warn" };
  return { label: `Waiting for ${r.partner ?? "your coworker"}`, tone: "warn" };
}

/** "Ben asked you to take Tue 3p–11p". */
export function swapAskLine(from: string, s: { starts_at: string; ends_at: string }): string {
  return `${from || "A coworker"} asked you to take ${weekday(s.starts_at)} ${fmtSpan(s)}`;
}
