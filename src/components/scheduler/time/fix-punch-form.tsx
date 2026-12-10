// "Fix this punch" (B9): new clock-in and clock-out (America/Denver) and a
// required reason, saved by fixPunch as an approved correction marked Manual.
// The original punch is never changed and stays on record. Used by
// Scheduler › Time's History drawer and Documentation › Records (the inline
// time cell and the record sheet). Reports unsaved typing through onDirty so
// the drawer or dialog around it can ask before it closes.
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { isEvvLockedCode } from "@/lib/evv-codes";
import { fixPunch } from "@/lib/scheduler/time.functions";
import { fromDenverInput, punchProblem, toDenverInput } from "@/lib/scheduler/time-punches";
import { PUNCH_QUERIES } from "./punch-queries";

export type FixablePunch = {
  id: string;
  service_type_code: string;
  clock_in_timestamp: string;
  clock_out_timestamp: string | null;
  corrected_clock_in: string | null;
  corrected_clock_out: string | null;
  review_status: string | null;
};

export function FixPunchForm({
  orgId,
  punch,
  onDone,
  onDirty,
  compact = false,
}: {
  orgId: string;
  punch: FixablePunch;
  onDone: () => void;
  onDirty?: (dirty: boolean) => void;
  compact?: boolean;
}) {
  const qc = useQueryClient();
  const save = useServerFn(fixPunch);
  const approved = punch.review_status === "approved" && punch.corrected_clock_in;
  const startIn = toDenverInput(approved ? punch.corrected_clock_in : punch.clock_in_timestamp);
  const startOut = toDenverInput(
    approved ? punch.corrected_clock_out : (punch.corrected_clock_out ?? punch.clock_out_timestamp),
  );
  const [inVal, setIn] = useState(startIn);
  const [outVal, setOut] = useState(startOut);
  const [reason, setReason] = useState("");
  const dirty = inVal !== startIn || outVal !== startOut || !!reason.trim();
  useEffect(() => onDirty?.(dirty), [dirty, onDirty]);
  const inIso = fromDenverInput(inVal);
  const outIso = fromDenverInput(outVal);
  const problem = punchProblem(inIso, outIso, reason);

  const m = useMutation({
    mutationFn: () =>
      save({
        data: {
          organization_id: orgId,
          timesheet_id: punch.id,
          clock_in: inIso!,
          clock_out: outIso!,
          reason: reason.trim(),
        },
      }),
    onSuccess: () => {
      toast.success("Correction saved · original kept");
      for (const k of PUNCH_QUERIES) void qc.invalidateQueries({ queryKey: k });
      onDirty?.(false);
      onDone();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "That didn't save. Try again."),
  });

  const id = `fix-${punch.id}`;
  const size = compact ? "h-8 text-xs" : "min-h-11";
  return (
    <div className="space-y-2" onClick={(e) => e.stopPropagation()}>
      {isEvvLockedCode(punch.service_type_code) && (
        <p className="text-xs text-[var(--hive-text-muted)]">
          EVV punch: this fix bills here but doesn't change what was already sent to UEVV.
        </p>
      )}
      <div className={compact ? "grid gap-1" : "grid gap-3 sm:grid-cols-2"}>
        <div>
          <Label htmlFor={`${id}-in`} className="text-xs">
            Clock-in
          </Label>
          <Input
            id={`${id}-in`}
            autoFocus
            type="datetime-local"
            className={size}
            value={inVal}
            onChange={(e) => setIn(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor={`${id}-out`} className="text-xs">
            Clock-out
          </Label>
          <Input
            id={`${id}-out`}
            type="datetime-local"
            className={size}
            value={outVal}
            onChange={(e) => setOut(e.target.value)}
          />
        </div>
      </div>
      <div>
        <Label htmlFor={`${id}-why`} className="text-xs">
          Why (required)
        </Label>
        <Textarea
          id={`${id}-why`}
          rows={compact ? 2 : 3}
          maxLength={1000}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Forgot to clock out; left at 4:00p per the house log"
          className={compact ? "text-xs" : undefined}
        />
      </div>
      {problem && (inVal || outVal || reason) ? (
        <p className="text-xs text-[var(--hive-text-muted)]">{problem}</p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size={compact ? "sm" : "default"}
          className={compact ? "" : "min-h-11"}
          disabled={!!problem || m.isPending}
          title={problem ?? undefined}
          onClick={() => m.mutate()}
        >
          Save correction
        </Button>
        <Button
          type="button"
          variant="outline"
          size={compact ? "sm" : "default"}
          className={compact ? "" : "min-h-11"}
          onClick={() => {
            onDirty?.(false);
            onDone();
          }}
        >
          Cancel
        </Button>
      </div>
      <p className="text-xs text-[var(--hive-text-muted)]">
        Saved as an approved correction with your name. The original punch stays on record.
      </p>
    </div>
  );
}
