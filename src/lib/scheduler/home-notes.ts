// Home-shift notes on the phone (B14), the pure part: who the notes are for,
// each resident's readiness against the agency's note minimum, what blocks
// clock-out, which day an entry files to, the "I didn't support" and absence
// reasons, the group-activity check and the home-shift clock-in check.
// Entries are daily_logs rows (entry_kind goal | other | group |
// not_supported), written by home-notes.functions.ts and read by
// home-shift.server.ts and components/scheduler/phone/home-shift/. No Nectar
// or AI anywhere on home notes.
import { countNoteWords } from "../nectar-note-gate.ts";
import { fmtClock } from "./board-model.ts";
import type { NotesOverride } from "./punch-history.ts";
import { CLOCK_IN_LEAD_MIN } from "./phone.ts";
import { dayKey } from "./time.ts";

export type EntryKind = "goal" | "other" | "group" | "not_supported";

export type HomeEntry = {
  id: string;
  client_id: string;
  entry_kind: EntryKind;
  goal_id: string | null;
  group_id: string | null;
  narrative: string;
  status: string;
  denial_reason: string | null;
  log_date: string;
};

/** "I didn't support <name>": the narrative of a not_supported entry. */
export const NOT_SUPPORTED_REASONS = [
  "Asleep my whole shift",
  "With family or a visitor",
  "Refused support",
  "Another staff supported them",
] as const;

/** A home shift: a home and no client (a 1:1 shift names its client and uses the punch pad). */
export const isHomeShift = (s: { team_id: string | null; client_id: string | null }) =>
  !!s.team_id && !s.client_id;

/** Entries after midnight file to the next day: the Denver day the entry was first saved. */
export const logDateFor = (now: Date): string => dayKey(now);

export type Readiness = {
  ok: boolean;
  words: number;
  label: string;
  /** What's open: a picked goal with an empty box, or too few words. */
  problem: "empty_goal" | "short" | null;
};

/**
 * One resident's notes from this team member on this shift, in order:
 * a picked goal with an empty box blocks (fill it or unpick it); then words
 * in goal, other and group entries together reach the minimum; then a group
 * activity tagged to them covers them (it needed the minimum to save); then
 * "I didn't support", then a supervisor override (given, or asked at
 * clock-out, which lets the team member leave).
 */
export function residentReadiness(
  entries: readonly Pick<HomeEntry, "entry_kind" | "narrative">[],
  minWords: number,
  override: NotesOverride | null = null,
): Readiness {
  const counted = entries.filter((e) => e.entry_kind !== "not_supported");
  const words = counted.reduce((n, e) => n + countNoteWords(e.narrative), 0);
  if (entries.some((e) => e.entry_kind === "goal" && !e.narrative.trim()))
    return {
      ok: false,
      words,
      label: "Empty goal box: fill it or unpick it",
      problem: "empty_goal",
    };
  if (words >= minWords) return { ok: true, words, label: `✓ ${words} words`, problem: null };
  if (entries.some((e) => e.entry_kind === "group"))
    return { ok: true, words, label: "Covered by a group activity", problem: null };
  const skipped = entries.find((e) => e.entry_kind === "not_supported");
  if (skipped)
    return { ok: true, words, label: `Didn't support: ${skipped.narrative}`, problem: null };
  if (override === "given") return { ok: true, words, label: "Supervisor override", problem: null };
  if (override === "asked") return { ok: true, words, label: "Override asked", problem: null };
  return { ok: false, words, label: `${words} of ${minWords} words`, problem: "short" };
}

export type Resident = { id: string; name: string };
export type Blocker = Resident & { readiness: Readiness };

/** Everyone in "Before you clock out" with something still open. */
export function clockOutBlockers(
  residents: readonly Resident[],
  entries: readonly Pick<HomeEntry, "client_id" | "entry_kind" | "narrative">[],
  minWords: number,
  overrides: ReadonlyMap<string, NotesOverride>,
): Blocker[] {
  return residents
    .map((r) => ({
      ...r,
      readiness: residentReadiness(
        entries.filter((e) => e.client_id === r.id),
        minWords,
        overrides.get(r.id) ?? null,
      ),
    }))
    .filter((b) => !b.readiness.ok);
}

/** The refusal when clock-out is tried with something open. */
export function clockOutRefusal(blockers: readonly Blocker[]): string | null {
  if (!blockers.length) return null;
  const list = blockers.map(
    (b) => `${b.name.split(/\s+/)[0]} (${b.readiness.label.toLowerCase()})`,
  );
  return `Before you clock out: ${list.join(", ")}. Write more, say you didn't support them, or ask for an override.`;
}

/** Absence day reasons on the phone, and the client_absences reason each saves as. */
export const ABSENCE_CHIPS = [
  { label: "Sick", reason: "other" },
  { label: "In the hospital", reason: "hospital" },
  { label: "Vacation or trip", reason: "vacation" },
  { label: "Family visit", reason: "other" },
  { label: "Other", reason: "other" },
] as const;
export type AbsenceChip = (typeof ABSENCE_CHIPS)[number]["label"];

/** The client_absences row fields for a chip and the typed detail ("Other" needs the detail). */
export function absenceFields(
  chip: string,
  detail: string,
): { reason: "hospital" | "vacation" | "other"; notes: string } | { problem: string } {
  const c = ABSENCE_CHIPS.find((x) => x.label === chip);
  if (!c) return { problem: "Pick why they're away today." };
  const d = detail.trim();
  if (c.label === "Other" && !d) return { problem: "Say why they're away today." };
  return { reason: c.reason, notes: d ? `${c.label}: ${d}` : c.label };
}

/** Why a group activity can't be saved yet, or null. */
export function groupProblem(text: string, clientIds: readonly string[], minWords: number) {
  if (new Set(clientIds).size < 2) return "Tag two or more people who took part.";
  const w = countNoteWords(text);
  if (w < minWords)
    return `${w} of ${minWords} words. Say what you did together and how each person took part.`;
  return null;
}

/** Why the team member can't clock in to this home shift now, or null. */
export function homeClockInProblem(
  shift: {
    staff_id: string | null;
    team_id: string | null;
    client_id: string | null;
    starts_at: string;
    ends_at: string;
    status: string;
    published: boolean;
  },
  userId: string,
  now: Date,
  hasOpenPunch: boolean,
): string | null {
  if (shift.staff_id !== userId) return "This isn't your shift.";
  if (!isHomeShift(shift)) return "This shift is with a client. Clock in from their page.";
  if (!shift.published || shift.status === "cancelled" || shift.status === "declined")
    return "This shift isn't on your schedule any more.";
  const t = now.getTime();
  const opens = new Date(shift.starts_at).getTime() - CLOCK_IN_LEAD_MIN * 60_000;
  if (t < opens)
    return `Clock in opens at ${fmtClock(new Date(opens).toISOString())}, ${CLOCK_IN_LEAD_MIN} minutes before the start.`;
  if (t >= new Date(shift.ends_at).getTime())
    return "This shift has ended. Ask your lead to add your time.";
  if (hasOpenPunch) return "You're still clocked in somewhere else. Clock out there first.";
  return null;
}

/** The autosave key of a goal or Other box: one row per (resident, kind, goal). */
export const boxKey = (clientId: string, kind: "goal" | "other", goalId: string | null = null) =>
  kind === "goal" ? `${clientId}|goal|${goalId}` : `${clientId}|other`;

/**
 * The entries as the screen shows them while typing: saved rows with any
 * unsaved text from the boxes over them, plus an Other box typed into before
 * its first save. Readiness on the phone reads this; the server reads the
 * saved rows.
 */
type Box = Pick<HomeEntry, "client_id" | "entry_kind" | "goal_id" | "narrative">;
export function withDrafts(
  entries: readonly Box[],
  drafts: Readonly<Record<string, string>>,
): Box[] {
  const keyOf = (e: Box) =>
    e.entry_kind === "goal" || e.entry_kind === "other"
      ? boxKey(e.client_id, e.entry_kind, e.goal_id)
      : null;
  const seen = new Set<string>();
  const out: Box[] = entries.map((e) => {
    const k = keyOf(e);
    if (k) seen.add(k);
    return k && k in drafts ? { ...e, narrative: drafts[k]! } : e;
  });
  for (const [k, text] of Object.entries(drafts)) {
    const [clientId, kind] = k.split("|");
    if (seen.has(k) || kind !== "other" || !text.trim() || !clientId) continue;
    out.push({ client_id: clientId, entry_kind: "other", goal_id: null, narrative: text });
  }
  return out;
}

/** DOM id of a resident's section on the home-shift page (Go to section). */
export const sectionId = (clientId: string) => `notes-${clientId}`;
