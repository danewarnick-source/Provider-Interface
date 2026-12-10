// Give away one of their shifts (B13), opened under the shift on Requests ›
// Give away or swap: the whole shift, "I can stay until" a time (gives the
// rest) or "I can start at" a time (gives the start). The part is always the
// start or end of the shift (give-away.ts). Sends giveAwayShift; the lead
// splits or keeps it in Needs you.
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { fmtClock } from "@/lib/scheduler/board-model";
import {
  giveAwayProblem,
  giveChoices,
  giveHint,
  givenPart,
  partLabel,
  type GiveMode,
  type Span,
} from "@/lib/scheduler/give-away";
import { giveAwayShift } from "@/lib/scheduler/give-swap.functions";
import { errText, useRequestsRefresh } from "./use-my-requests";

const MODES: Array<{ key: GiveMode; label: string }> = [
  { key: "whole", label: "The whole shift" },
  { key: "until", label: "I can stay until" },
  { key: "from", label: "I can start at" },
];

const chip = (on: boolean) =>
  `min-h-11 rounded-md border px-3 text-sm font-semibold ${on ? "border-[var(--hive-text)] bg-[var(--hive-text)] text-[var(--hive-surface)]" : "border-[var(--hive-border)]"}`;

export function GiveAwayForm({
  orgId,
  shift,
  onDone,
}: {
  orgId: string;
  shift: Span & { id: string };
  onDone: () => void;
}) {
  const choices = giveChoices(shift);
  const [mode, setMode] = useState<GiveMode>("whole");
  const [at, setAt] = useState<string | null>(null);
  const part = givenPart(shift, mode, at);
  const problem =
    mode !== "whole" && !at ? "Pick a time." : giveAwayProblem(shift, part, new Date());
  const run = useServerFn(giveAwayShift);
  const refresh = useRequestsRefresh();
  const send = useMutation({
    mutationFn: () =>
      run({
        data: {
          organizationId: orgId,
          shiftId: shift.id,
          partStartsAt: part?.starts_at ?? null,
          partEndsAt: part?.ends_at ?? null,
        },
      }),
    onSuccess: () => {
      toast.success("Sent to your lead");
      refresh();
      onDone();
    },
    onError: (e) => toast.error(errText(e)),
  });

  return (
    <div className="space-y-2 border-t border-[var(--hive-border)] pt-2">
      <div role="radiogroup" aria-label="What to give away" className="flex flex-wrap gap-1">
        {MODES.filter((m) => m.key === "whole" || choices.length > 0).map((m) => (
          <button
            key={m.key}
            type="button"
            role="radio"
            aria-checked={mode === m.key}
            onClick={() => {
              setMode(m.key);
              setAt(null);
            }}
            className={chip(mode === m.key)}
          >
            {m.label}
          </button>
        ))}
      </div>
      {mode !== "whole" && (
        <div role="radiogroup" aria-label="Time" className="flex flex-wrap gap-1">
          {choices.map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={at === t}
              onClick={() => setAt(t)}
              className={chip(at === t)}
            >
              {fmtClock(t)}
            </button>
          ))}
        </div>
      )}
      {!problem && <p className="text-sm text-[var(--hive-text-muted)]">{giveHint(shift, part)}</p>}
      <Button
        className="min-h-11"
        disabled={!!problem || send.isPending}
        title={problem ?? undefined}
        onClick={() => send.mutate()}
      >
        Offer {partLabel(shift, part)}
      </Button>
      {problem && <p className="text-xs text-[var(--hive-text-muted)]">{problem}</p>}
    </div>
  );
}
