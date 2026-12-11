// Nectar's draft of an RHS day's summary (B17, Dane Dec 11 Q4), the pure
// part: the prompt built only from that client's entries that day (goal
// boxes, other support, group activities, from every staff member), and the
// guard that throws a draft away when it holds a name, number or date that
// is in none of the entries (the progress-summary "never invent" rule and
// unsupportedFacts). The draft is advisory: saved as draft_text and shown
// "Draft by Nectar"; the lead saves the summary. Called by
// note-draft.functions.ts. No I/O.
import { unsupportedFacts } from "../progress-summaries/progress-summary-review.ts";
import { entryKindLabel } from "./note-review.ts";

export type DraftEntry = { staff: string; kind: string | null; goal: string | null; text: string };

const NEVER_INVENT = `- NEVER invent anything: no events, activities, numbers, times, names, medications, staff actions, conversations, quotes or plans that are not in the entries. Any number or name you write must already be in an entry.`;

/** The lines Nectar may draw from: each entry, labelled with who wrote it and its kind. */
export function draftSources(entries: readonly DraftEntry[]): string[] {
  return entries.map(
    (e) =>
      `${e.staff} · ${entryKindLabel(e.kind)}${e.goal ? ` (goal: ${e.goal})` : ""}: ${e.text.trim()}`,
  );
}

export function draftPrompt(firstName: string, entries: readonly DraftEntry[]) {
  const system = `You write the daily summary for one person in a staffed residential home (RHS), from the staff entries below and nothing else.
${NEVER_INVENT}
- Past tense, third person, professional and objective. One paragraph, 3–6 sentences. Plain text: no headings, bullets or markdown.
- Combine every entry: goal work, other support and group activities, and how ${firstName} responded. Name the staff who wrote the entries.
- Output STRICT JSON only: {"summary":"…"}`;
  const user = `PERSON: ${firstName}\n\nENTRIES:\n${draftSources(entries)
    .map((l) => `- ${l}`)
    .join("\n")}`;
  return { system, user };
}

/** The summary from Nectar's JSON answer, or "" when it isn't there. */
export function parseDraft(raw: string): string {
  const s = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```$/, "");
  try {
    const j = JSON.parse(s) as { summary?: unknown };
    return typeof j.summary === "string" ? j.summary.trim() : "";
  } catch {
    return "";
  }
}

// Capitalized words that start sentences or name roles, never a person.
const COMMON = new Set(
  (
    "a an the he she they his her hers their them it its this that these those then there " +
    "staff after before during in on at by for from with while when today tonight overall " +
    "both each throughout together also later morning afternoon evening night " +
    "residential home house goal goals other support group activity " +
    "i we our you no yes not and but so as to of rhs"
  ).split(/\s+/),
);

const words = (s: string) => s.toLowerCase().match(/[a-z][a-z'’-]*/g) ?? [];

/** Capitalized words in `text` (likely names) that appear in none of `sources`. */
export function unsupportedNames(text: string, sources: readonly string[]): string[] {
  const known = new Set(sources.flatMap(words));
  const out: string[] = [];
  for (const m of text.matchAll(/\b[A-Z][a-zA-Z'’-]+/g)) {
    const w = m[0].toLowerCase().replace(/['’]s$/, "");
    if (COMMON.has(w) || known.has(w) || known.has(m[0].toLowerCase())) continue;
    if (!out.includes(m[0])) out.push(m[0]);
  }
  return out;
}

export type DraftCheck = { ok: true; text: string } | { ok: false; error: string; facts: string[] };

/** A draft is used only when every name, number and date in it is in the entries. */
export function checkDraft(draft: string, sources: readonly string[]): DraftCheck {
  const text = draft.trim();
  if (!text) return { ok: false, error: "Nectar didn't write a draft. Try again.", facts: [] };
  const facts = [...unsupportedFacts(text, sources), ...unsupportedNames(text, sources)];
  if (facts.length)
    return {
      ok: false,
      error:
        "Nectar's draft had details that aren't in the entries, so it wasn't used. Write the summary yourself or try again.",
      facts,
    };
  return { ok: true, text };
}
