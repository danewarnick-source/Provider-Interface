// One resident's section in My notes (B14): their plan goals as chips (tap to
// open or close that goal's box), one box per picked goal, and Other support,
// with a live word count against the agency minimum. Boxes autosave
// (use-home-shift.ts). Unpicking a goal with text asks first, since the text
// goes with it.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { countNoteWords } from "@/lib/nectar-note-gate";
import { residentReadiness, sectionId, type HomeEntry } from "@/lib/scheduler/home-notes";
import type { HomeResident, HomeShiftView } from "@/lib/scheduler/home-shift.server";
import { Pill } from "@/components/scheduler/board/board-ui";
import type { HomeShiftCtl } from "./use-home-shift";

type Shown = Pick<HomeEntry, "client_id" | "entry_kind" | "goal_id" | "narrative">[];

export function ResidentSection({
  ctl,
  view,
  resident: r,
  entries,
}: {
  ctl: HomeShiftCtl;
  view: HomeShiftView;
  resident: HomeResident;
  entries: Shown;
}) {
  const [confirmUnpick, setConfirmUnpick] = useState<string | null>(null);
  const mine = entries.filter((e) => e.client_id === r.id);
  const st = residentReadiness(mine, view.minWords, view.overrides[r.id] ?? null);
  const goalText = (id: string) => mine.find((e) => e.entry_kind === "goal" && e.goal_id === id);
  const other = mine.find((e) => e.entry_kind === "other")?.narrative ?? "";
  const groups = mine.filter((e) => e.entry_kind === "group").length;
  const picked = r.goals.filter((g) => goalText(g.id));

  return (
    <section
      id={sectionId(r.id)}
      className="space-y-3 rounded-xl border border-[var(--hive-border)] bg-[var(--hive-surface)] p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{r.name}</h3>
        <Pill tone={st.ok ? "ok" : "warn"}>{st.label}</Pill>
      </div>
      {r.goals.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs font-semibold text-[var(--hive-text-muted)]">Goals you worked on</p>
          <div className="flex flex-wrap gap-2">
            {r.goals.map((g) => {
              const on = !!goalText(g.id);
              return (
                <Button
                  key={g.id}
                  variant={on ? "default" : "outline"}
                  aria-pressed={on}
                  className="h-auto min-h-11 whitespace-normal text-left"
                  disabled={ctl.busy === `goal:${g.id}`}
                  onClick={() => {
                    if (!on) return void ctl.pickGoal(r.id, g.id);
                    if (goalText(g.id)?.narrative.trim()) return setConfirmUnpick(g.id);
                    void ctl.unpickGoal(r.id, g.id);
                  }}
                >
                  ◎ {g.text}
                </Button>
              );
            })}
          </div>
        </div>
      )}
      {confirmUnpick && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--hive-border)] p-2 text-sm">
          <span className="flex-1">Unpick this goal? What you wrote in its box goes with it.</span>
          <Button
            variant="outline"
            className="min-h-11"
            onClick={() => {
              void ctl.unpickGoal(r.id, confirmUnpick);
              setConfirmUnpick(null);
            }}
          >
            Unpick and remove the text
          </Button>
          <Button variant="outline" className="min-h-11" onClick={() => setConfirmUnpick(null)}>
            Keep it
          </Button>
        </div>
      )}
      {picked.map((g) => (
        <Box
          key={g.id}
          id={`box-${r.id}-${g.id}`}
          label={`◎ ${g.text}`}
          placeholder="What you did on this goal and how they responded"
          value={goalText(g.id)?.narrative ?? ""}
          onChange={(t) => ctl.type(r.id, "goal", g.id, t)}
        />
      ))}
      <Box
        id={`box-${r.id}-other`}
        label="Other support"
        placeholder="Meals, health, mood, outings, anything not tied to a goal"
        value={other}
        onChange={(t) => ctl.type(r.id, "other", null, t)}
      />
      {groups > 0 && (
        <p className="text-xs text-[var(--hive-text-muted)]">
          Tagged in {groups} group activit{groups === 1 ? "y" : "ies"}; those words count here too.
        </p>
      )}
    </section>
  );
}

function Box({
  id,
  label,
  placeholder,
  value,
  onChange,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (t: string) => void;
}) {
  const words = countNoteWords(value);
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <Textarea
        id={id}
        rows={3}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <p className="text-xs text-[var(--hive-text-muted)]">
        {words} word{words === 1 ? "" : "s"}
      </p>
    </div>
  );
}
