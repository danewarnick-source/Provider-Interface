// Before you clock out (B14): everyone home today with where their notes
// stand. Anyone under the minimum, or with a picked goal's box empty, gets Go
// to <name>'s section, I didn't support <name> (four reasons) and Ask for an
// override (Dane Dec 10: the lead gives it from Needs you; asking lets the
// team member clock out). Clock out stays disabled, with the reason, until
// nothing is open; the server checks the same rule (clockOutHomeShift).
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  NOT_SUPPORTED_REASONS,
  residentReadiness,
  type HomeEntry,
  sectionId,
} from "@/lib/scheduler/home-notes";
import type { HomeShiftView } from "@/lib/scheduler/home-shift.server";
import { Pill } from "@/components/scheduler/board/board-ui";
import type { HomeShiftCtl } from "./use-home-shift";

type Shown = Pick<HomeEntry, "client_id" | "entry_kind" | "goal_id" | "narrative">[];

export function ClockOutPanel({
  ctl,
  view,
  entries,
  onClose,
}: {
  ctl: HomeShiftCtl;
  view: HomeShiftView;
  entries: Shown;
  onClose: () => void;
}) {
  const [skipping, setSkipping] = useState<string | null>(null);
  const rows = view.residents
    .filter((r) => !r.absence)
    .map((r) => ({
      r,
      st: residentReadiness(
        entries.filter((e) => e.client_id === r.id),
        view.minWords,
        view.overrides[r.id] ?? null,
      ),
    }));
  const open = rows.filter((x) => !x.st.ok).length;
  const first = (name: string) => name.split(/\s+/)[0];
  const go = (id: string) => {
    onClose();
    setTimeout(
      () => document.getElementById(sectionId(id))?.scrollIntoView({ behavior: "smooth" }),
      50,
    );
  };
  return (
    <section
      aria-label="Before you clock out"
      className="space-y-3 rounded-xl border border-[var(--hive-gold)] bg-[var(--hive-surface)] p-4"
    >
      <h2 className="text-base font-semibold">Before you clock out</h2>
      <p className="text-sm text-[var(--hive-text-muted)]">
        Everyone home during your shift needs an entry from you, or a reason you didn't support
        them.
      </p>
      {rows.map(({ r, st }) => (
        <div key={r.id} className="space-y-2 rounded-lg border border-[var(--hive-border)] p-3">
          <div className="flex items-center justify-between gap-2">
            <b className="text-sm">{r.name}</b>
            <Pill tone={st.ok ? "ok" : "crit"}>{st.label}</Pill>
          </div>
          {!st.ok && (
            <div className="flex flex-wrap gap-2">
              <Button className="min-h-11" onClick={() => go(r.id)}>
                Go to {first(r.name)}'s section
              </Button>
              {st.problem === "short" && (
                <>
                  <Button
                    variant="outline"
                    className="min-h-11"
                    onClick={() => setSkipping(skipping === r.id ? null : r.id)}
                  >
                    I didn't support {first(r.name)}
                  </Button>
                  <Button
                    variant="outline"
                    className="min-h-11"
                    disabled={ctl.busy === `ov:${r.id}`}
                    onClick={() => void ctl.askOverride(r.id)}
                  >
                    Ask for an override
                  </Button>
                </>
              )}
            </div>
          )}
          {skipping === r.id && !st.ok && (
            <div
              role="group"
              aria-label="Why you didn't support them"
              className="flex flex-wrap gap-2"
            >
              {NOT_SUPPORTED_REASONS.map((reason) => (
                <Button
                  key={reason}
                  variant="outline"
                  className="min-h-11"
                  disabled={ctl.busy === `skip:${r.id}`}
                  onClick={() => void ctl.notSupported(r.id, reason).then(() => setSkipping(null))}
                >
                  {reason}
                </Button>
              ))}
            </div>
          )}
          {view.overrides[r.id] === "asked" && (
            <p className="text-xs text-[var(--hive-text-muted)]">
              Your lead sees this in Needs you and gives the override with a reason.
            </p>
          )}
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button
          className="min-h-11"
          disabled={open > 0 || ctl.busy === "clockout"}
          title={
            open
              ? `${open} ${open === 1 ? "person needs" : "people need"} an entry first.`
              : undefined
          }
          onClick={() => void ctl.clockOut()}
        >
          {ctl.busy === "clockout" ? "Clocking out…" : "Clock out"}
        </Button>
        <Button variant="outline" className="min-h-11" onClick={onClose}>
          Not yet
        </Button>
      </div>
      {open > 0 && (
        <p className="text-xs text-[var(--hive-text-muted)]">
          {open} {open === 1 ? "person needs" : "people need"} an entry first.
        </p>
      )}
    </section>
  );
}
