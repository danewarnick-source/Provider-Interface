// Amendments to an approved daily note (B17, Dane Dec 11 Q5): the approved
// text is never overwritten; each change is appended with who, when, the
// reason and the text before and after. Pure; used by
// note-review-write.server.ts (amendNote) and note-review.functions.ts.

export type Amendment = {
  at: string;
  by: string;
  by_name: string;
  reason: string;
  before: string;
  after: string;
};

export function readAmendments(raw: unknown): Amendment[] {
  return Array.isArray(raw)
    ? raw.filter(
        (a): a is Amendment =>
          !!a && typeof a === "object" && typeof (a as Amendment).after === "string",
      )
    : [];
}

/** The note's text now: the last amendment's, else the approved summary. */
export function currentText(summary: string | null, amendments: readonly Amendment[]): string {
  return amendments.length ? amendments[amendments.length - 1]!.after : (summary ?? "");
}

/** The list with one more amendment, or the reason it's refused. */
export function addAmendment(
  list: readonly Amendment[],
  summary: string | null,
  input: { reason: string; text: string; by: string; byName: string; at: string },
): { ok: true; list: Amendment[] } | { ok: false; error: string } {
  const reason = input.reason.trim();
  const after = input.text.trim();
  const before = currentText(summary, list).trim();
  if (!reason) return { ok: false, error: "Say why you're amending the note." };
  if (!after) return { ok: false, error: "Write the amended text." };
  if (after === before) return { ok: false, error: "Change the text first." };
  return {
    ok: true,
    list: [...list, { at: input.at, by: input.by, by_name: input.byName, reason, before, after }],
  };
}
