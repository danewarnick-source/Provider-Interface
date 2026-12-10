// The agency's note minimum (B18): words per client per shift, one number for
// every staff note: home-shift entries, the 1:1 clock-out note in the punch
// pad and the host-home daily note. Owner sets it in Scheduling settings ›
// Notes (org_shift_behavior_settings.note_min_words). Pure. Read by
// hooks/use-note-min-words.ts (screens) and loadNoteMinWords (server checks).

export const DEFAULT_NOTE_MIN_WORDS = 20;
export const NOTE_MIN_WORDS_FLOOR = 5;
export const NOTE_MIN_WORDS_CEILING = 500;

/** Why this minimum can't be saved, or null. The database check matches. */
export function noteMinimumProblem(n: number): string | null {
  if (!Number.isInteger(n)) return "Enter a whole number of words.";
  if (n < NOTE_MIN_WORDS_FLOOR)
    return `The minimum is at least ${NOTE_MIN_WORDS_FLOOR} words, so every note says what the person did.`;
  if (n > NOTE_MIN_WORDS_CEILING) return `Keep it at ${NOTE_MIN_WORDS_CEILING} words or fewer.`;
  return null;
}

/** The setting's value, or the default when the agency has no settings row yet. */
export function noteMinWordsOf(row: { note_min_words?: number | null } | null | undefined): number {
  const n = Number(row?.note_min_words);
  return Number.isInteger(n) && n >= NOTE_MIN_WORDS_FLOOR ? n : DEFAULT_NOTE_MIN_WORDS;
}

/** The agency's minimum, read with any database client (RLS: members read it). */
export async function loadNoteMinWords(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any,
  orgId: string,
): Promise<number> {
  const { data, error } = await db
    .from("org_shift_behavior_settings")
    .select("note_min_words")
    .eq("organization_id", orgId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return noteMinWordsOf(data);
}
