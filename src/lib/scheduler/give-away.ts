// Giving away a shift, or part of it (B13). Pure. A team member gives away the
// whole shift, or the end of it ("I can stay until 7p" gives 7p → the end) or
// the start of it ("I can start at 7p" gives the start → 7p). The part is
// always at the start or the end and inside the shift. The lead then splits
// it ("Split and offer the part": the person keeps the rest, the part becomes
// an open shift) or keeps it. Called by the phone (give-away-sheet.tsx), the
// staff server call (phone-requests.functions.ts), the split
// (give-away.server.ts) and Needs you (needs-list.ts).
import { fmtClock } from "./board-model.ts";

export type Span = { starts_at: string; ends_at: string };
export type GiveMode = "whole" | "until" | "from";

const ms = (iso: string) => new Date(iso).getTime();
const HOUR = 3_600_000;

/** Hidden once the shift has started (and for a cancelled shift). */
export function canGiveAway(s: Span & { status?: string | null }, now: Date): boolean {
  return s.status !== "cancelled" && ms(s.starts_at) > now.getTime();
}

/** The whole hours strictly inside the shift, for "until" / "from" choices. */
export function giveChoices(s: Span): string[] {
  const out: string[] = [];
  const end = ms(s.ends_at);
  for (
    let t = Math.floor(ms(s.starts_at) / HOUR) * HOUR + HOUR;
    t < end && out.length < 24;
    t += HOUR
  )
    out.push(new Date(t).toISOString());
  return out;
}

/** The part given away; null = the whole shift. */
export function givenPart(s: Span, mode: GiveMode, at: string | null): Span | null {
  if (mode === "whole" || !at) return null;
  return mode === "until"
    ? { starts_at: at, ends_at: s.ends_at }
    : { starts_at: s.starts_at, ends_at: at };
}

/** Why this give-away can't be sent or split, or null. */
export function giveAwayProblem(s: Span, part: Span | null, now: Date): string | null {
  if (ms(s.starts_at) <= now.getTime()) return "That shift already started. Call your lead.";
  if (!part) return null;
  const a = ms(part.starts_at);
  const b = ms(part.ends_at);
  if (!(a < b)) return "Pick a time inside the shift.";
  if (a < ms(s.starts_at) || b > ms(s.ends_at)) return "Pick a time inside the shift.";
  if (a === ms(s.starts_at) && b === ms(s.ends_at)) return null;
  if (a !== ms(s.starts_at) && b !== ms(s.ends_at))
    return "Give away the start or the end of the shift, not the middle.";
  if (a <= now.getTime()) return "That part already started.";
  return null;
}

/** Is the part the whole shift (or none given)? */
export const isWhole = (s: Span, part: Span | null) =>
  !part || (ms(part.starts_at) === ms(s.starts_at) && ms(part.ends_at) === ms(s.ends_at));

/** The split: what the person keeps and what becomes open. Null for a whole shift. */
export function splitShift(s: Span, part: Span | null): { kept: Span; given: Span } | null {
  if (!part || isWhole(s, part)) return null;
  const kept =
    ms(part.starts_at) === ms(s.starts_at)
      ? { starts_at: part.ends_at, ends_at: s.ends_at }
      : { starts_at: s.starts_at, ends_at: part.starts_at };
  return { kept, given: { starts_at: part.starts_at, ends_at: part.ends_at } };
}

/** "the whole shift" or "7p–11p". */
export function partLabel(s: Span, part: Span | null): string {
  return isWhole(s, part)
    ? "the whole shift"
    : `${fmtClock(part!.starts_at)}–${fmtClock(part!.ends_at)}`;
}

/** The phone's hint: "Someone takes 7p–11p. You keep 3p–7p until your lead decides." */
export function giveHint(s: Span, part: Span | null): string {
  const split = splitShift(s, part);
  if (!split) return "Someone else takes the whole shift. You keep it until your lead decides.";
  return `Someone else takes ${partLabel(s, split.given)}. You keep ${fmtClock(split.kept.starts_at)}–${fmtClock(split.kept.ends_at)}.`;
}
