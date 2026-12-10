// A punch's history (evv_timesheets.edit_audit_history_log): the entries each
// write appends and the plain sentence for each one. Pure. Writers: the
// admin's fixPunch / addPunch (time.functions.ts), the team member's own
// fix or missed punch (my-punches.functions.ts, B13), and the home-shift
// notes override (B14): asked by the team member at clock-out
// (home-shift.functions.ts), given by the lead from Needs you
// (punch-review.functions.ts). Readers: Scheduler ›
// Time's History drawer and Documentation › Records' record sheet. The
// original punch is never changed; every entry says what was asked or done.
import { fmtClock } from "./board-model.ts";
import { fmtStamp } from "./time-punches.ts";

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

/** The JSON a team member's own fix request appends (same shape as at clock-out). */
export function staffFixEntry(a: {
  by: string;
  at: string;
  from: { in: string | null; out: string | null };
  to: { in: string; out: string };
  reason: string;
}) {
  return {
    kind: "staff_correction_request",
    requested_by: a.by,
    requested_at: a.at,
    from: { clock_in: a.from.in, clock_out: a.from.out },
    to: { clock_in: a.to.in, clock_out: a.to.out },
    reason: a.reason,
  };
}

/** The JSON a team member's own missed punch starts its history with. */
export function staffAddedEntry(a: {
  by: string;
  at: string;
  to: { in: string; out: string };
  reason: string;
}) {
  return {
    kind: "staff_punch_added",
    by: a.by,
    at: a.at,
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
  return [
    ...new Set([...findings].sort((x, y) => rank(x.level) - rank(y.level)).map((f) => f.message)),
  ];
}

/** The team member asks for a supervisor override on one resident's short notes (B14). */
export function overrideAskedEntry(a: {
  by: string;
  at: string;
  clientId: string;
  clientName: string;
}) {
  return {
    kind: "notes_override_asked",
    by: a.by,
    at: a.at,
    client_id: a.clientId,
    client_name: a.clientName,
  };
}

/** The lead gives that override, with the reason (Timesheets edit). */
export function overrideGivenEntry(a: {
  by: string;
  byName: string;
  at: string;
  clientId: string;
  clientName: string;
  reason: string;
}) {
  return {
    kind: "notes_override_given",
    by: a.by,
    by_name: a.byName,
    at: a.at,
    client_id: a.clientId,
    client_name: a.clientName,
    reason: a.reason,
  };
}

export type NotesOverride = "asked" | "given";

/** Each resident's notes override on this punch: given wins over asked. */
export function notesOverrides(log: unknown): Map<string, NotesOverride> {
  const out = new Map<string, NotesOverride>();
  if (!Array.isArray(log)) return out;
  for (const raw of log) {
    const e = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const id = typeof e.client_id === "string" ? e.client_id : "";
    if (!id) continue;
    if (e.kind === "notes_override_given") out.set(id, "given");
    else if (e.kind === "notes_override_asked" && !out.has(id)) out.set(id, "asked");
  }
  return out;
}

/** Residents whose override was asked and not given yet, with the name saved on the ask. */
export function overridesWaiting(log: unknown): { clientId: string; clientName: string }[] {
  const state = notesOverrides(log);
  const seen = new Set<string>();
  const out: { clientId: string; clientName: string }[] = [];
  if (!Array.isArray(log)) return out;
  for (const raw of log) {
    const e = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const id = typeof e.client_id === "string" ? e.client_id : "";
    if (e.kind !== "notes_override_asked" || state.get(id) !== "asked" || seen.has(id)) continue;
    seen.add(id);
    out.push({ clientId: id, clientName: typeof e.client_name === "string" ? e.client_name : "" });
  }
  return out;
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
    if (e.kind === "staff_punch_added") {
      const who = str(e.by) ? nameOf(str(e.by)) : "The team member";
      return {
        at: str(e.at) || null,
        text: `${who} added a missed punch (${span(e.to as Obj)}) for review.${why}`,
      };
    }
    if (e.kind === "notes_override_asked") {
      const who = str(e.by) ? nameOf(str(e.by)) : "The team member";
      return {
        at: str(e.at) || null,
        text: `${who} asked for a supervisor override on ${str(e.client_name) || "a resident"}'s notes, which were under the minimum at clock-out.`,
      };
    }
    if (e.kind === "notes_override_given")
      return {
        at: str(e.at) || null,
        text: `${str(e.by_name) || "A lead"} gave a supervisor override on ${str(e.client_name) || "a resident"}'s notes.${why}`,
      };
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
