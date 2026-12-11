// Review notes and the daily note (B16 + B17), the pure part: which entries
// make one client's note for one day and code, the contract check (RHS
// §21.3(9) / (3), HHS §11.3(10)), the note's status, the host-away rule
// (Dane, Dec 11, Q3) and the HHS summary (the host's note is the summary).
// Amendments: note-amendments.ts; the overnight rule: overnight.ts. Read by
// note-review-load.server.ts
// (Review notes, the daily note, approve) and the components in
// components/scheduler/notes-review/. No I/O.

export type NoteCode = "RHS" | "HHS";

/** A daily_logs row as the review reads it. */
export type NoteEntry = {
  id: string;
  user_id: string;
  entry_kind: string | null;
  group_id: string | null;
  goal_id: string | null;
  narrative: string;
  status: string;
  denial_reason: string | null;
  denied_by: string | null;
  original_text: string | null;
  created_at: string;
};

export type NoteStatus =
  "ready" | "missing" | "sent_back" | "approved" | "open" | "absent" | "away_not_hhs";

export const STATUS_LABEL: Record<NoteStatus, string> = {
  ready: "Ready",
  missing: "Missing info",
  sent_back: "Sent back",
  approved: "Approved",
  open: "Day still open",
  absent: "Absent",
  away_not_hhs: "Away · not HHS",
};

/** Pill tone (components/scheduler/board/board-ui.tsx Tone). */
export const STATUS_TONE: Record<NoteStatus, "ok" | "warn" | "crit" | "info" | "na"> = {
  ready: "ok",
  missing: "crit",
  sent_back: "warn",
  approved: "info",
  open: "na",
  absent: "na",
  away_not_hhs: "na",
};

/** Reason chips on Send back (Dane, Dec 11); "your own" is free text. */
export const SEND_BACK_REASONS = [
  "Too short",
  "Missing what they did",
  "Missing how they responded",
  "Wrong client",
] as const;

/** Labels for the kind of entry, shown on each entry in the daily note. */
export function entryKindLabel(kind: string | null): string {
  if (kind === "goal") return "Goal";
  if (kind === "other") return "Other support";
  if (kind === "group") return "Group activity";
  if (kind === "not_supported") return "Didn't support";
  return "Daily note";
}

// ─── Host away (Q3) ────────────────────────────────────────────────────────

/** home: the host is home; covered: agency staff cover in the home; elsewhere: not HHS. */
export type HhsDayKind = "home" | "covered" | "elsewhere";

export type HostTimeOff = {
  staff_id: string;
  start_date: string;
  end_date: string;
  status: string;
  coverage: string | null;
};

/**
 * The host's approved time off covering `date` decides the day: staying
 * elsewhere is not an HHS day; any other approved time off means the covering
 * staff's entries and overnight make the HHS day.
 */
export function hhsDayKind(
  hostId: string | null,
  timeOff: readonly HostTimeOff[],
  date: string,
): HhsDayKind {
  if (!hostId) return "home";
  const away = timeOff.filter(
    (t) =>
      t.staff_id === hostId &&
      t.status === "approved" &&
      t.start_date <= date &&
      t.end_date >= date,
  );
  if (!away.length) return "home";
  return away.some((t) => t.coverage === "elsewhere") ? "elsewhere" : "covered";
}

/**
 * The entries that make the note. RHS: home-shift entries (entry_kind set).
 * HHS: the host's daily note (no entry_kind); on a covered day the covering
 * staff's home-shift entries count too.
 */
export function noteEntries<E extends Pick<NoteEntry, "entry_kind">>(
  code: NoteCode,
  kind: HhsDayKind,
  rows: readonly E[],
): E[] {
  if (code === "RHS") return rows.filter((r) => r.entry_kind !== null);
  if (kind === "covered") return [...rows];
  return rows.filter((r) => r.entry_kind === null);
}

/** Not sent back: the entries that count toward the note. */
export const liveEntries = <E extends Pick<NoteEntry, "status">>(rows: readonly E[]) =>
  rows.filter((r) => r.status !== "rejected");

/** HHS: the host's note is the summary (entries in time order, joined). */
export function hhsSummary(rows: readonly Pick<NoteEntry, "narrative" | "created_at">[]): string {
  return [...rows]
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((r) => r.narrative.trim())
    .filter(Boolean)
    .join("\n\n");
}

// ─── Contract check ────────────────────────────────────────────────────────

export type NoteFacts = {
  code: NoteCode;
  date: string;
  clientName: string;
  /** Entries for this note (noteEntries), any status. */
  entries: readonly Pick<NoteEntry, "user_id" | "status" | "narrative" | "created_at">[];
  staffNames: ReadonlyMap<string, string>;
  /** RHS: the lead's saved summary. */
  summary: string | null;
  /** HHS: the overnight is confirmed (hhs_monthly_attendance Present). */
  overnight: boolean;
  /** An absence covering the day (client_absences, or an HHS Away row), with its reason. */
  absence: { reason: string } | null;
};

export type Check = { key: string; label: string; ok: boolean; value: string; ref?: string };

const STAFF_REF: Record<NoteCode, string> = { RHS: "§21.3(9)", HHS: "§11.3(10)" };

/** The staff who wrote the live entries, by name, in first-entry order. */
export function noteAuthors(f: Pick<NoteFacts, "entries" | "staffNames">): string[] {
  const ids = [
    ...new Set(
      [...liveEntries(f.entries)]
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map((e) => e.user_id),
    ),
  ];
  return ids.map((id) => f.staffNames.get(id) ?? "Staff");
}

/** Each contract field, ✓ or !. An absence day checks the reason instead of entries. */
export function contractChecks(f: NoteFacts): Check[] {
  const ref = STAFF_REF[f.code];
  const out: Check[] = [
    { key: "person", label: "Person", ok: !!f.clientName.trim(), value: f.clientName, ref },
    { key: "date", label: "Date", ok: /^\d{4}-\d{2}-\d{2}$/.test(f.date), value: f.date, ref },
    { key: "code", label: "Service code", ok: true, value: f.code, ref },
  ];
  if (f.absence) {
    out.push({
      key: "absence",
      label: "Absence reason",
      ok: !!f.absence.reason.trim(),
      value: f.absence.reason.trim() || "No reason recorded",
      ref: f.code === "RHS" ? "§21.3(3)" : ref,
    });
    return out;
  }
  const live = liveEntries(f.entries);
  const unsigned = live.some((e) => e.status === "pending_staff_attestation");
  const authors = noteAuthors(f);
  out.push({
    key: "staff",
    label: "Staff name(s)",
    ok: authors.length > 0 && !unsigned,
    value: !authors.length
      ? "No entries yet"
      : unsigned
        ? `${authors.join(", ")} · not signed yet`
        : authors.join(", "),
    ref,
  });
  const summary = f.code === "HHS" ? hhsSummary(live) : (f.summary ?? "").trim();
  out.push({
    key: "summary",
    label: "Written summary",
    ok: live.length > 0 && !!summary,
    value: !live.length
      ? "No entries yet"
      : summary
        ? f.code === "HHS"
          ? "The host's note"
          : "Saved by the lead"
        : "Not written yet",
    ref,
  });
  if (f.code === "HHS")
    out.push({
      key: "overnight",
      label: "Overnight confirmed",
      ok: f.overnight,
      value: f.overnight ? "Stayed overnight" : "Overnight not confirmed",
    });
  return out;
}

// ─── Status ────────────────────────────────────────────────────────────────

export type StatusInput = {
  approved: boolean;
  dayKind: HhsDayKind;
  absent: boolean;
  dayOpen: boolean;
  entries: readonly Pick<NoteEntry, "status">[];
  checks: readonly Pick<Check, "ok">[];
};

/** One status per client, day and code (the order is the rule). */
export function noteStatus(s: StatusInput): NoteStatus {
  if (s.approved) return "approved";
  if (s.dayKind === "elsewhere") return "away_not_hhs";
  if (s.absent) return "absent";
  if (s.dayOpen) return "open";
  if (s.entries.some((e) => e.status === "rejected")) return "sent_back";
  return s.checks.every((c) => c.ok) ? "ready" : "missing";
}

/**
 * RHS: the day closes when every home shift that day has a clocked-out punch
 * (at least one shift), or once the day is over. HHS: once the day is over.
 */
export function isDayOpen(
  code: NoteCode,
  date: string,
  today: string,
  shifts: readonly { clockedOut: boolean }[] = [],
): boolean {
  if (date < today) return false;
  if (date > today) return true;
  if (code === "HHS") return true;
  return !(shifts.length > 0 && shifts.every((s) => s.clockedOut));
}

/** Why approve is refused, or null. Approve needs at least one entry and every check ✓. */
export function approveProblem(
  status: NoteStatus,
  checks: readonly Check[],
  liveCount: number,
): string | null {
  if (status === "approved") return "This note is already approved.";
  if (liveCount === 0) return "A note with no entries can't be approved.";
  if (status !== "ready") {
    const bad = checks.find((c) => !c.ok);
    return bad ? `Fix first: ${bad.label} (${bad.value}).` : "This note isn't ready to approve.";
  }
  return null;
}
