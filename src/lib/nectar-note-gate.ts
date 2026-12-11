// Word counting for staff notes, and when NECTAR may draft a 1:1 progress
// note: once the staff member has written the agency's note minimum
// (note-minimum.ts; Scheduling settings › Notes).

export function countNoteWords(text: string): number {
  const t = text.trim();
  if (!t) return 0;
  return t.split(/\s+/).filter(Boolean).length;
}

export function nectarDraftReady(text: string, minWords: number): boolean {
  return countNoteWords(text) >= minWords;
}
