// Requests › Give away or swap (B13): their upcoming shifts that haven't
// started, each with Give away (give-away-form.tsx: the whole shift, or "I can
// stay until" / "I can start at") and Swap (swap-form.tsx: only coworkers who
// pass the rules). They keep the shift until the lead decides. Their own
// give-aways and swaps follow with status. A shift already asked about says so.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useMyShifts } from "@/hooks/use-my-shifts";
import { fmtSpan } from "@/lib/scheduler/board-model";
import { canGiveAway, partLabel } from "@/lib/scheduler/give-away";
import { shiftWhen } from "@/lib/scheduler/late-punch";
import { placeLine } from "@/lib/scheduler/phone";
import { swapPill } from "@/lib/scheduler/phone-requests";
import { addDaysKey, dayKey } from "@/lib/scheduler/time";
import { Pill } from "@/components/scheduler/board/board-ui";
import { GiveAwayForm } from "./give-away-form";
import { SwapForm } from "./swap-form";
import { CARD, useMyRequests } from "./use-my-requests";
import { useNow } from "./use-phone-reads";

/** How far ahead shifts are listed. */
const DAYS_AHEAD = 27;

export function GiveSwapPanel({ orgId }: { orgId: string }) {
  const now = useNow();
  const today = dayKey(now);
  const { data: shifts = [], isLoading } = useMyShifts(today, addDaysKey(today, DAYS_AHEAD));
  const reqs = useMyRequests(orgId);
  const [open, setOpen] = useState<{ id: string; what: "give" | "swap" } | null>(null);
  const waiting = new Set(
    (reqs.data?.mine ?? []).filter((r) => r.status === "pending").map((r) => r.shift_id),
  );
  const upcoming = shifts.filter((s) => canGiveAway(s, now) && !s.called_out);

  return (
    <div className="space-y-4">
      <section className="space-y-2" aria-label="Your upcoming shifts">
        <p className="text-sm text-[var(--hive-text-muted)]">
          Pick a shift. You keep it until your lead decides.
        </p>
        {isLoading && <p className="text-sm text-[var(--hive-text-muted)]">Loading…</p>}
        {!isLoading && !upcoming.length && (
          <p className="text-sm text-[var(--hive-text-muted)]">
            No upcoming shifts in the next four weeks.
          </p>
        )}
        {upcoming.map((s) => {
          const asked = waiting.has(s.id);
          const mine = open?.id === s.id ? open.what : null;
          return (
            <div key={s.id} className={`${CARD} space-y-2`}>
              <div className="flex flex-wrap items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{shiftWhen(s)}</p>
                  <p className="truncate text-xs text-[var(--hive-text-muted)]">{placeLine(s)}</p>
                </div>
                {asked ? (
                  <Pill tone="warn">Asked · waiting</Pill>
                ) : (
                  <div className="flex gap-2">
                    <Button
                      variant={mine === "give" ? "default" : "outline"}
                      className="min-h-11"
                      aria-expanded={mine === "give"}
                      onClick={() => setOpen(mine === "give" ? null : { id: s.id, what: "give" })}
                    >
                      Give away
                    </Button>
                    <Button
                      variant={mine === "swap" ? "default" : "outline"}
                      className="min-h-11"
                      aria-expanded={mine === "swap"}
                      onClick={() => setOpen(mine === "swap" ? null : { id: s.id, what: "swap" })}
                    >
                      Swap
                    </Button>
                  </div>
                )}
              </div>
              {mine === "give" && (
                <GiveAwayForm orgId={orgId} shift={s} onDone={() => setOpen(null)} />
              )}
              {mine === "swap" && <SwapForm orgId={orgId} shift={s} onDone={() => setOpen(null)} />}
            </div>
          );
        })}
      </section>

      <section className="space-y-2" aria-label="Your give-aways and swaps">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--hive-text-muted)]">
          Yours
        </h3>
        {reqs.data?.mine.length ? (
          reqs.data.mine.map((r) => {
            const pill = swapPill(r);
            const part =
              r.part_starts_at && r.part_ends_at
                ? { starts_at: r.part_starts_at, ends_at: r.part_ends_at }
                : null;
            return (
              <div key={r.id} className={`${CARD} flex items-center gap-3`}>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">
                    {r.kind === "give_away"
                      ? `Give away ${part ? fmtSpan(part) : partLabel(r, null)}`
                      : `Swap with ${r.partner ?? "a coworker"}`}
                  </p>
                  <p className="truncate text-xs text-[var(--hive-text-muted)]">
                    {shiftWhen(r)}
                    {r.place ? ` · ${r.place}` : ""}
                  </p>
                </div>
                <Pill tone={pill.tone}>{pill.label}</Pill>
              </div>
            );
          })
        ) : (
          <p className="text-sm text-[var(--hive-text-muted)]">
            {reqs.isLoading ? "Loading…" : "None yet."}
          </p>
        )}
      </section>
    </div>
  );
}
