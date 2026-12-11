// Group activities on the Home shift page (B14, Dane Dec 10: saved on each
// tagged resident, linked): Add → write it once, tag two or more people who
// are home, Save group activity (the minimum applies). The list shows each
// activity once with who was tagged. FiledList is what the page shows after
// clock-out: every entry filed on the shift.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { countNoteWords } from "@/lib/nectar-note-gate";
import { groupProblem, type HomeEntry } from "@/lib/scheduler/home-notes";
import type { HomeShiftView } from "@/lib/scheduler/home-shift.server";
import { Pill } from "@/components/scheduler/board/board-ui";
import type { HomeShiftCtl } from "./use-home-shift";

const nameOf = (v: HomeShiftView, id: string) =>
  v.residents.find((r) => r.id === id)?.name ?? "Resident";

/** Group rows folded to one per activity, with the people tagged. */
function activities(entries: readonly HomeEntry[]) {
  const by = new Map<string, { text: string; people: string[] }>();
  for (const e of entries) {
    if (e.entry_kind !== "group" || !e.group_id) continue;
    const a = by.get(e.group_id) ?? { text: e.narrative, people: [] };
    a.people.push(e.client_id);
    by.set(e.group_id, a);
  }
  return [...by.entries()];
}

export function GroupActivities({ ctl, view }: { ctl: HomeShiftCtl; view: HomeShiftView }) {
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const [tagged, setTagged] = useState<string[]>([]);
  const [discard, setDiscard] = useState(false);
  const reset = () => {
    setAdding(false);
    setDiscard(false);
    setText("");
    setTagged([]);
  };
  const home = view.residents.filter((r) => !r.absence);
  const problem = groupProblem(text, tagged, view.minWords);
  const tooFew = home.length < 2 ? "Fewer than two people are home today." : null;
  const list = activities(view.entries);
  return (
    <section className="space-y-3 rounded-xl border border-[var(--hive-border)] bg-[var(--hive-surface)] p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">Group activities</h2>
          <p className="text-sm text-[var(--hive-text-muted)]">
            One activity with two or more people. Counts for everyone you tag.
          </p>
        </div>
        {!adding && (
          <Button
            variant="outline"
            className="min-h-11"
            disabled={!!tooFew}
            title={tooFew ?? undefined}
            onClick={() => setAdding(true)}
          >
            Add group activity
          </Button>
        )}
      </div>
      {adding && (
        <div className="space-y-2 rounded-lg border border-[var(--hive-border)] p-3">
          <label htmlFor="group-text" className="text-sm font-semibold">
            What did you do together, and how did each person take part?
          </label>
          <Textarea
            id="group-text"
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <p className="text-xs text-[var(--hive-text-muted)]">
            {countNoteWords(text)} of {view.minWords} words
          </p>
          <p className="text-sm font-semibold">Who took part? (2 or more)</p>
          <div className="flex flex-wrap gap-2">
            {home.map((r) => {
              const on = tagged.includes(r.id);
              return (
                <Button
                  key={r.id}
                  variant={on ? "default" : "outline"}
                  aria-pressed={on}
                  className="min-h-11"
                  onClick={() =>
                    setTagged(on ? tagged.filter((x) => x !== r.id) : [...tagged, r.id])
                  }
                >
                  {r.name}
                </Button>
              );
            })}
          </div>
          {problem && <p className="text-xs text-[var(--hive-text-muted)]">{problem}</p>}
          <div className="flex flex-wrap gap-2">
            <Button
              className="min-h-11"
              disabled={!!problem || ctl.busy === "group"}
              onClick={() => void ctl.addGroup(tagged, text).then((ok) => ok && reset())}
            >
              Save group activity
            </Button>
            <Button
              variant="outline"
              className="min-h-11"
              onClick={() => (text.trim() && !discard ? setDiscard(true) : reset())}
            >
              {discard ? "Discard what you wrote" : "Cancel"}
            </Button>
          </div>
        </div>
      )}
      {list.length === 0 && !adding && (
        <p className="text-sm text-[var(--hive-text-muted)]">None yet.</p>
      )}
      {list.map(([id, a]) => (
        <div key={id} className="space-y-1 rounded-lg border border-[var(--hive-border)] p-3">
          <div className="flex flex-wrap gap-1">
            <Pill tone="info">Group activity</Pill>
            {a.people.map((p) => (
              <Pill key={p} tone="na">
                {nameOf(view, p)}
              </Pill>
            ))}
          </div>
          <p className="text-sm">{a.text}</p>
        </div>
      ))}
    </section>
  );
}

const KIND: Record<string, string> = {
  goal: "Goal",
  other: "Other support",
  not_supported: "Didn't support",
};

export function FiledList({ view }: { view: HomeShiftView }) {
  const singles = view.entries.filter((e) => e.entry_kind !== "group");
  const groups = activities(view.entries);
  const goal = (id: string | null) =>
    view.residents.flatMap((r) => r.goals).find((g) => g.id === id)?.text;
  return (
    <section className="space-y-2 rounded-xl border border-[var(--hive-border)] bg-[var(--hive-surface)] p-4">
      <h2 className="text-base font-semibold">What you filed</h2>
      <p className="text-sm text-[var(--hive-text-muted)]">
        Each box became an entry in that person's daily note.
      </p>
      {singles.length + groups.length === 0 && <p className="text-sm">Nothing filed.</p>}
      {singles.map((e) => (
        <div
          key={e.id}
          className="space-y-1 border-t border-[var(--hive-border)] pt-2 first:border-t-0"
        >
          <p className="text-xs font-semibold text-[var(--hive-text-muted)]">
            {nameOf(view, e.client_id)} ·{" "}
            {e.entry_kind === "goal" ? `◎ ${goal(e.goal_id) ?? "Goal"}` : KIND[e.entry_kind]}
          </p>
          <p className="text-sm">{e.narrative}</p>
        </div>
      ))}
      {groups.map(([id, a]) => (
        <div key={id} className="space-y-1 border-t border-[var(--hive-border)] pt-2">
          <p className="text-xs font-semibold text-[var(--hive-text-muted)]">
            Group activity · {a.people.map((p) => nameOf(view, p)).join(", ")}
          </p>
          <p className="text-sm">{a.text}</p>
        </div>
      ))}
    </section>
  );
}
