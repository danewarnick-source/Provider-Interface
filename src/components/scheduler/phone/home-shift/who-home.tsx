// Who's home on the Home shift page (B14, Dane Dec 10: Home or Absence day
// only). Each resident shows Home or Absence day and where their notes stand.
// Change → Home / Absence day; an absence day needs a reason (a chip, plus
// detail for "Other") and saves the client's absence for the shift's day,
// which the home page counts against the plan year.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ABSENCE_CHIPS, residentReadiness, type HomeEntry } from "@/lib/scheduler/home-notes";
import type { HomeShiftView } from "@/lib/scheduler/home-shift.server";
import { Pill } from "@/components/scheduler/board/board-ui";
import type { HomeShiftCtl } from "./use-home-shift";

type Shown = Pick<HomeEntry, "client_id" | "entry_kind" | "goal_id" | "narrative">[];

export function WhoHome({
  ctl,
  view,
  entries,
}: {
  ctl: HomeShiftCtl;
  view: HomeShiftView;
  entries: Shown;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <section className="space-y-2 rounded-xl border border-[var(--hive-border)] bg-[var(--hive-surface)] p-4">
      <h2 className="text-base font-semibold">Who's home</h2>
      <p className="text-sm text-[var(--hive-text-muted)]">
        Mark anyone away for the day. An absence day needs a reason.
      </p>
      {view.residents.length === 0 && (
        <p className="text-sm">No one lives at this home yet. Your lead adds residents.</p>
      )}
      <ul className="divide-y divide-[var(--hive-border)]">
        {view.residents.map((r) => {
          const st = residentReadiness(
            entries.filter((e) => e.client_id === r.id),
            view.minWords,
            view.overrides[r.id] ?? null,
          );
          return (
            <li key={r.id} className="space-y-2 py-2">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{r.name}</p>
                  <p className="text-xs text-[var(--hive-text-muted)]">
                    {r.absence ? (r.absence.notes ?? "Absence day") : `Your notes: ${st.label}`}
                  </p>
                </div>
                {r.absence ? <Pill tone="warn">Absence day</Pill> : <Pill tone="ok">Home</Pill>}
                <Button
                  variant="outline"
                  className="min-h-11"
                  aria-label={`Change ${r.name}'s day`}
                  onClick={() => setEditing(editing === r.id ? null : r.id)}
                >
                  Change
                </Button>
              </div>
              {editing === r.id && (
                <DayForm
                  ctl={ctl}
                  clientId={r.id}
                  absent={!!r.absence}
                  canUnmark={!r.absence || r.absence.oneDay}
                  onDone={() => setEditing(null)}
                />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function DayForm({
  ctl,
  clientId,
  absent,
  canUnmark,
  onDone,
}: {
  ctl: HomeShiftCtl;
  clientId: string;
  absent: boolean;
  canUnmark: boolean;
  onDone: () => void;
}) {
  const [away, setAway] = useState(absent);
  const [chip, setChip] = useState<string>("");
  const [detail, setDetail] = useState("");
  const busy = ctl.busy === `day:${clientId}`;
  const needs = away && !absent && (!chip || (chip === "Other" && !detail.trim()));
  const off =
    !canUnmark && !away
      ? "This absence covers more than today. Ask your lead to change it."
      : needs
        ? "Pick why they're away today."
        : null;
  return (
    <div className="space-y-2 rounded-lg border border-[var(--hive-border)] p-3">
      <div role="group" aria-label="Their day" className="flex flex-wrap gap-2">
        {[
          [false, "Home"],
          [true, "Absence day"],
        ].map(([v, label]) => (
          <Button
            key={String(label)}
            variant={away === v ? "default" : "outline"}
            aria-pressed={away === v}
            className="min-h-11"
            onClick={() => setAway(v as boolean)}
          >
            {label}
          </Button>
        ))}
      </div>
      {away && !absent && (
        <div className="space-y-2">
          <p className="text-sm font-semibold">Reason (required)</p>
          <div className="flex flex-wrap gap-2">
            {ABSENCE_CHIPS.map((c) => (
              <Button
                key={c.label}
                variant={chip === c.label ? "default" : "outline"}
                aria-pressed={chip === c.label}
                className="min-h-11"
                onClick={() => setChip(c.label)}
              >
                {c.label}
              </Button>
            ))}
          </div>
          <Input
            aria-label="Add detail"
            placeholder="Add detail"
            value={detail}
            onChange={(e) => setDetail(e.target.value)}
            className="min-h-11"
          />
          <p className="text-xs text-[var(--hive-text-muted)]">
            Uses one absence day this plan year.
          </p>
        </div>
      )}
      {off && <p className="text-xs text-[var(--hive-text-muted)]">{off}</p>}
      <div className="flex flex-wrap gap-2">
        <Button
          className="min-h-11"
          disabled={busy || !!off || away === absent}
          onClick={() => void ctl.setDay(clientId, away, chip, detail).then((ok) => ok && onDone())}
        >
          Save
        </Button>
        <Button variant="outline" className="min-h-11" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
