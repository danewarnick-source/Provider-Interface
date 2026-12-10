// Scheduler › Time (B9), the pure part: what each punch's status pills are,
// its hours, the week's total, the filter chips, the times a punch fix or an
// added punch may have, and the punch's history (edit_audit_history_log) in
// plain words. No I/O. Callers: components/scheduler/time/ (the page, the
// History drawer, the fix and add-punch forms), Documentation › Records' time
// fix (records-tab.tsx, record-detail-sheet.tsx) and time.functions.ts.
//
// The original punch (clock_in_timestamp / clock_out_timestamp) is never
// changed after the clock-in: a fix lives in corrected_clock_in/out, and
// bills only once review_status is 'approved' (billing-units.ts).
import { computeEntryUnits } from "../billing-units.ts";
import { denverWallToIso } from "../denver-date.ts";
import { isDailyServiceCode } from "../service-billing.ts";
import { fmtClock, wallClock } from "./board-model.ts";
import { LATE_NUDGE_MINUTES } from "./late-punch.ts";
import { isStaleOpenPunch } from "./open-punch.ts";
import { dayKey } from "./time.ts";

export type TimePunch = {
  id: string;
  staff_id: string;
  client_id: string;
  service_type_code: string;
  scheduled_shift_id: string | null;
  clock_in_timestamp: string;
  clock_out_timestamp: string | null;
  corrected_clock_in: string | null;
  corrected_clock_out: string | null;
  review_status: string | null;
  review_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  edit_reason: string | null;
  edited_by: string | null;
  edited_at: string | null;
  edited_by_admin_name: string | null;
  is_edited_by_admin: boolean | null;
  shift_entry_type: string | null;
  override_reason: string | null;
  edit_audit_history_log: unknown;
};

export type PillKey =
  | "approved"
  | "fix_waiting"
  | "sent_back"
  | "late"
  | "on_shift"
  | "missing_out"
  | "unscheduled"
  | "manual";

export type PunchPill = {
  key: PillKey;
  label: string;
  tone: "ok" | "warn" | "crit" | "info" | "na";
};

const status = (p: Pick<TimePunch, "review_status">) => (p.review_status ?? "clean").toLowerCase();

/** Admin-entered or admin-fixed (the "Manual" pill; marked as a manual entry for EVV). */
export const isManual = (p: Pick<TimePunch, "shift_entry_type" | "is_edited_by_admin">) =>
  p.shift_entry_type === "Manual_Entry" || !!p.is_edited_by_admin;

/** The times that count: an approved fix, else the original punch. */
export function countedTimes(p: TimePunch): { in: string; out: string | null } {
  if (status(p) === "approved" && p.corrected_clock_in && p.corrected_clock_out)
    return { in: p.corrected_clock_in, out: p.corrected_clock_out };
  return { in: p.clock_in_timestamp, out: p.clock_out_timestamp };
}

/**
 * Status pills, the main one first. `shiftStart` is the linked shift's start
 * (null when unscheduled or not loaded).
 */
export function punchPills(p: TimePunch, shiftStart: string | null, now: Date): PunchPill[] {
  const out: PunchPill[] = [];
  const st = status(p);
  const open = !countedTimes(p).out;
  if (st === "needs_review") out.push({ key: "fix_waiting", label: "Fix waiting", tone: "info" });
  else if (st === "rejected")
    out.push({ key: "sent_back", label: "Asked for more detail", tone: "warn" });
  if (open && st !== "needs_review")
    out.push(
      isStaleOpenPunch(p.clock_in_timestamp, now)
        ? { key: "missing_out", label: "Missing clock-out", tone: "crit" }
        : { key: "on_shift", label: "On shift", tone: "info" },
    );
  if (!out.length) out.push({ key: "approved", label: "Approved", tone: "ok" });
  if (
    shiftStart &&
    new Date(p.clock_in_timestamp).getTime() >
      new Date(shiftStart).getTime() + LATE_NUDGE_MINUTES * 60_000
  )
    out.push({
      key: "late",
      label: p.override_reason?.trim() ? "Late · reason saved" : "Late",
      tone: "warn",
    });
  if (!p.scheduled_shift_id) out.push({ key: "unscheduled", label: "Unscheduled", tone: "na" });
  if (isManual(p)) out.push({ key: "manual", label: "Manual", tone: "na" });
  return out;
}

/**
 * Hours for one punch, from the times that count. Quarter-hour codes round
 * the punch to the nearest quarter hour (computeEntryUnits); daily-rate codes
 * show plain hours. Null while the punch has no clock-out.
 */
export function punchHours(p: TimePunch): number | null {
  const t = countedTimes(p);
  if (!t.out) return null;
  if (isDailyServiceCode(p.service_type_code))
    return Math.max(0, new Date(t.out).getTime() - new Date(t.in).getTime()) / 3_600_000;
  return computeEntryUnits(t.in, t.out) / 4;
}

/** The week's hours: the rows' hours added up, never re-rounded. */
export function totalHours(punches: readonly TimePunch[]): number {
  return punches.reduce((sum, p) => sum + (punchHours(p) ?? 0), 0);
}

/** "7.25 h"; plain hours keep up to two decimals. */
export function fmtHours(h: number | null): string {
  if (h == null) return "—";
  return `${Number(h.toFixed(2))} h`;
}

export const TIME_FILTERS = ["fix", "unscheduled", "missing", "manual"] as const;
export type TimeFilter = (typeof TIME_FILTERS)[number];
export const TIME_FILTER_LABEL: Record<TimeFilter, string> = {
  fix: "Fix waiting",
  unscheduled: "Unscheduled",
  missing: "Missing clock-out",
  manual: "Manual",
};
const FILTER_PILL: Record<TimeFilter, PillKey> = {
  fix: "fix_waiting",
  unscheduled: "unscheduled",
  missing: "missing_out",
  manual: "manual",
};

export const isTimeFilter = (v: unknown): v is TimeFilter => TIME_FILTERS.includes(v as TimeFilter);

/** Does a row with these pills show under this chip (undefined = All)? */
export const matchesFilter = (pills: readonly PunchPill[], f: TimeFilter | undefined) =>
  !f || pills.some((x) => x.key === FILTER_PILL[f]);

/** A datetime-local value ("2026-12-08T08:05") for an instant, Denver wall clock. */
export function toDenverInput(iso: string | null): string {
  return iso ? `${dayKey(iso)}T${wallClock(iso)}` : "";
}

/** The instant for a Denver datetime-local value; null when empty or malformed. */
export function fromDenverInput(v: string): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(v);
  return m ? denverWallToIso(m[1]!, Number(m[2]), Number(m[3])) : null;
}

/** Why these times and reason can't be saved, or null. Shared by the forms and the server. */
export function punchProblem(inIso: string | null, outIso: string | null, reason: string) {
  if (!inIso || !outIso) return "Enter both the clock-in and the clock-out.";
  const ms = new Date(outIso).getTime() - new Date(inIso).getTime();
  if (!(ms > 0)) return "The clock-out has to be after the clock-in.";
  if (ms > 24 * 3_600_000) return "A punch can't be longer than 24 hours. Add two punches.";
  if (reason.trim().length < 3) return "Say why, so the record shows it.";
  return null;
}

/** "Dec 8, 2026 8:05a", Denver. */
export function fmtStamp(iso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return iso;
  const day = d.toLocaleDateString("en-US", {
    timeZone: "America/Denver",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return `${day} ${fmtClock(iso)}`;
}

const span = (t: { clock_in?: string | null; clock_out?: string | null } | undefined) =>
  t?.clock_in
    ? `${fmtStamp(t.clock_in)} – ${t.clock_out ? fmtClock(t.clock_out) : "no clock-out"}`
    : "no times";

/** The JSON a punch fix (by an admin) appends to edit_audit_history_log. */
export function correctionEntry(a: {
  by: string;
  byName: string;
  at: string;
  from: { in: string | null; out: string | null };
  to: { in: string; out: string };
  reason: string;
}) {
  return {
    kind: "admin_correction",
    by: a.by,
    by_name: a.byName,
    at: a.at,
    from: { clock_in: a.from.in, clock_out: a.from.out },
    to: { clock_in: a.to.in, clock_out: a.to.out },
    reason: a.reason,
  };
}

/** The JSON an added punch starts its edit_audit_history_log with. */
export function addedEntry(a: {
  by: string;
  byName: string;
  at: string;
  to: { in: string; out: string };
  reason: string;
  /** Scheduler rule findings the reason overrode (kept for audit). */
  ruleNotes?: string[];
}) {
  return {
    kind: "admin_punch_added",
    by: a.by,
    by_name: a.byName,
    at: a.at,
    to: { clock_in: a.to.in, clock_out: a.to.out },
    reason: a.reason,
    ...(a.ruleNotes?.length ? { rule_notes: a.ruleNotes } : {}),
  };
}

/**
 * The rule findings on an admin-added punch, as plain lines. Time already
 * worked never blocks: blocks and warnings alike become notes, blocks first.
 */
export function ruleNotes(findings: readonly { level: string; message: string }[]): string[] {
  const rank = (l: string) => (l === "block" ? 0 : 1);
  return [...new Set([...findings].sort((x, y) => rank(x.level) - rank(y.level)).map((f) => f.message))];
}

const FIELD: Record<string, string> = {
  clock_in_timestamp: "the clock-in",
  clock_out_timestamp: "the clock-out",
  rounded_clock_in: "the rounded clock-in",
  rounded_clock_out: "the rounded clock-out",
  corrected_clock_in: "the fixed clock-in",
  corrected_clock_out: "the fixed clock-out",
  review_status: "the review status",
  service_type_code: "the service code",
  status: "the status",
};

type Obj = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");

/** One plain sentence per history entry, oldest first. Unknown shapes say a change was recorded. */
export function historyLines(
  log: unknown,
  nameOf: (userId: string) => string,
): { at: string | null; text: string }[] {
  if (!Array.isArray(log)) return [];
  return log.map((raw) => {
    const e = (raw && typeof raw === "object" ? raw : {}) as Obj;
    const reason = str(e.reason).trim();
    const why = reason ? ` Reason: “${reason}”.` : "";
    if (e.kind === "staff_correction_request") {
      const who = str(e.requested_by) ? nameOf(str(e.requested_by)) : "The team member";
      return {
        at: str(e.requested_at) || null,
        text: `${who} asked to change ${span(e.from as Obj)} to ${span(e.to as Obj)}.${why}`,
      };
    }
    if (e.kind === "admin_correction")
      return {
        at: str(e.at) || null,
        text: `${str(e.by_name) || "An admin"} fixed the punch: ${span(e.from as Obj)} → ${span(e.to as Obj)}. The original stays on record.${why}`,
      };
    if (e.kind === "admin_punch_added")
      return {
        at: str(e.at) || null,
        text: `${str(e.by_name) || "An admin"} added this punch (${span(e.to as Obj)}).${why}${
          Array.isArray(e.rule_notes) && e.rule_notes.length
            ? ` Rules noted: ${(e.rule_notes as unknown[]).map(String).join(" ")}`
            : ""
        }`,
      };
    if (str(e.field_changed)) {
      const who = str(e.admin) || "An admin";
      if (e.field_changed === "created")
        return {
          at: str(e.timestamp) || null,
          text: `${who} added this punch. ${str(e.new_value)}`,
        };
      const f = FIELD[str(e.field_changed)] ?? str(e.field_changed).replace(/_/g, " ");
      return {
        at: str(e.timestamp) || null,
        text: `${who} changed ${f} from ${str(e.old_value) || "(empty)"} to ${str(e.new_value) || "(empty)"}.`,
      };
    }
    return { at: str(e.at) || str(e.timestamp) || null, text: "A change was recorded." };
  });
}
