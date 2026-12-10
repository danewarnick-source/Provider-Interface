// The clock-in, clock-out (Denver) and required reason fields of a team
// member's own punch fix or missed punch on My Schedule › Me (B13), with the
// send button. The checks are my-punches.ts myPunchProblem; the caller sends.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { myPunchProblem } from "@/lib/scheduler/my-punches";
import { fromDenverInput, toDenverInput } from "@/lib/scheduler/time-punches";

export type PunchTimes = { clock_in: string; clock_out: string; reason: string };

export function PunchTimesFields({
  id,
  startIn,
  startOut,
  extraProblem,
  busy,
  sendLabel,
  placeholder,
  onSend,
  onCancel,
}: {
  id: string;
  startIn: string | null;
  startOut: string | null;
  /** A problem outside these fields (e.g. no shift or client picked). */
  extraProblem?: string | null;
  busy: boolean;
  sendLabel: string;
  placeholder: string;
  onSend: (t: PunchTimes) => void;
  onCancel: () => void;
}) {
  const [inVal, setIn] = useState(toDenverInput(startIn));
  const [outVal, setOut] = useState(toDenverInput(startOut));
  const [reason, setReason] = useState("");
  const inIso = fromDenverInput(inVal);
  const outIso = fromDenverInput(outVal);
  const problem = extraProblem || myPunchProblem(inIso, outIso, reason, new Date());
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="grid gap-1">
          <Label htmlFor={`${id}-in`}>Clock-in</Label>
          <Input
            id={`${id}-in`}
            autoFocus
            type="datetime-local"
            className="min-h-11"
            value={inVal}
            onChange={(e) => setIn(e.target.value)}
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor={`${id}-out`}>Clock-out</Label>
          <Input
            id={`${id}-out`}
            type="datetime-local"
            className="min-h-11"
            value={outVal}
            onChange={(e) => setOut(e.target.value)}
          />
        </div>
      </div>
      <div className="grid gap-1">
        <Label htmlFor={`${id}-why`}>Why (required)</Label>
        <Textarea
          id={`${id}-why`}
          rows={2}
          maxLength={1000}
          value={reason}
          placeholder={placeholder}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
      {problem && <p className="text-xs text-[var(--hive-text-muted)]">{problem}</p>}
      <div className="flex flex-wrap gap-2">
        <Button
          className="min-h-11"
          disabled={!!problem || busy}
          title={problem ?? undefined}
          onClick={() => onSend({ clock_in: inIso!, clock_out: outIso!, reason: reason.trim() })}
        >
          {sendLabel}
        </Button>
        <Button variant="outline" className="min-h-11" onClick={onCancel}>
          Cancel
        </Button>
      </div>
      <p className="text-xs text-[var(--hive-text-muted)]">
        Your lead reviews it. The original punch and your fix both stay on record.
      </p>
    </div>
  );
}
