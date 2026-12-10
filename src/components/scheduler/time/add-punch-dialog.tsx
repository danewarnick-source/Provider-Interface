// "Add a punch" (B9, the demo's "They worked it: add the punch"): an admin
// enters a punch for a visit that happened without one. Team member, the
// shift (optional; from a Missed visit row it's prefilled and fixed), the
// client when the shift doesn't name one, the code when there's no shift,
// clock-in, clock-out (America/Denver) and a required reason. addPunch saves
// it marked Manual and runs the shared rules. Reads people, shifts, clients
// and 1056 codes from the board context, so it opens on Time and Needs you.
// Typed text is never dropped on click-out or Escape; Cancel discards it.
import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { clientName, codeActiveOn, isCancelled } from "@/lib/scheduler/board-model";
import { addPunch } from "@/lib/scheduler/time.functions";
import { fromDenverInput, punchProblem, toDenverInput } from "@/lib/scheduler/time-punches";
import { dayKey } from "@/lib/scheduler/time";
import { toastRuleWarnings } from "@/components/scheduler/shared/rule-warnings";
import { useBoard } from "@/components/scheduler/board/board-context";
import { shiftLabel } from "@/components/scheduler/board/shift-label";
import { PickField } from "./pick-field";
import { PUNCH_QUERIES } from "./punch-queries";

export function AddPunchDialog({ shiftId, onClose }: { shiftId?: string; onClose: () => void }) {
  const b = useBoard();
  const qc = useQueryClient();
  const save = useServerFn(addPunch);
  const fixed = shiftId ? b.shifts.find((s) => s.id === shiftId) : undefined;
  const [staffId, setStaff] = useState(fixed?.staff_id ?? "");
  const [pick, setPick] = useState(fixed?.id ?? "");
  const [clientId, setClient] = useState("");
  const [code, setCode] = useState("");
  const [inVal, setIn] = useState(toDenverInput(fixed?.starts_at ?? null));
  const [outVal, setOut] = useState(toDenverInput(fixed?.ends_at ?? null));
  const [reason, setReason] = useState("");

  const theirShifts = useMemo(
    () => b.shifts.filter((s) => s.staff_id === staffId && !isCancelled(s)),
    [b.shifts, staffId],
  );
  const shift = b.shifts.find((s) => s.id === pick);
  const needsClient = !shift?.client_id;
  const day = dayKey(fromDenverInput(inVal) ?? new Date());
  const clients = useMemo(
    () =>
      [...b.clients.values()]
        .filter((c) => !shift?.team_id || c.team_id === shift.team_id)
        .sort((x, y) => clientName(x).localeCompare(clientName(y))),
    [b.clients, shift],
  );
  const codes = [
    ...new Set(
      b.data.codes
        .filter((c) => c.client_id === clientId && codeActiveOn(c, day))
        .map((c) => c.service_code.toUpperCase()),
    ),
  ];
  const inIso = fromDenverInput(inVal);
  const outIso = fromDenverInput(outVal);
  const problem = !staffId
    ? "Pick the team member."
    : needsClient && !clientId
      ? "Pick the client this time was for."
      : !shift && !code
        ? "Pick the service code."
        : punchProblem(inIso, outIso, reason);

  const m = useMutation({
    mutationFn: () =>
      save({
        data: {
          organization_id: b.orgId,
          staff_id: staffId,
          shift_id: shift?.id ?? null,
          client_id: needsClient ? clientId : null,
          service_code: shift ? null : code,
          clock_in: inIso!,
          clock_out: outIso!,
          reason: reason.trim(),
        },
      }),
    onSuccess: (r) => {
      toast.success("Punch added · marked Manual");
      toastRuleWarnings(r);
      for (const k of PUNCH_QUERIES) void qc.invalidateQueries({ queryKey: k });
      onClose();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "That didn't save. Try again."),
  });

  const choose = (id: string) => {
    setPick(id);
    const s = b.shifts.find((x) => x.id === id);
    if (s) {
      setIn(toDenverInput(s.starts_at));
      setOut(toDenverInput(s.ends_at));
    }
  };
  const dirty = !!reason.trim() || (!fixed && !!staffId);

  return (
    <Dialog open onOpenChange={(o) => !o && !dirty && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add a punch</DialogTitle>
          <DialogDescription>
            For time that was worked without a clock-in. It's saved with your name and reason and
            marked Manual, so it's never mistaken for a GPS punch.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          {fixed ? (
            <p className="text-sm font-semibold">{shiftLabel(b, fixed.id)}</p>
          ) : (
            <>
              <PickField
                id="ap-who"
                label="Team member"
                empty="Pick someone…"
                autoFocus
                value={staffId}
                options={b.data.staff.map((p) => ({ value: p.id, label: p.name }))}
                onChange={(v) => {
                  setStaff(v);
                  setPick("");
                }}
              />
              <PickField
                id="ap-shift"
                label="Shift"
                empty="No shift (unscheduled)"
                disabled={!staffId}
                value={pick}
                options={theirShifts.map((s) => ({ value: s.id, label: shiftLabel(b, s.id) }))}
                onChange={choose}
              />
            </>
          )}
          {needsClient && (
            <PickField
              id="ap-client"
              label="Client"
              empty="Pick a client…"
              value={clientId}
              options={clients.map((c) => ({ value: c.id, label: clientName(c) }))}
              onChange={(v) => {
                setClient(v);
                setCode("");
              }}
            />
          )}
          {!shift && clientId && (
            <PickField
              id="ap-code"
              label="Service code"
              empty={codes.length ? "Pick a code…" : "No active code on the 1056 that day"}
              value={code}
              options={codes.map((c) => ({ value: c, label: c }))}
              onChange={setCode}
            />
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="ap-in">Clock-in</Label>
              <Input
                id="ap-in"
                type="datetime-local"
                className="min-h-11"
                value={inVal}
                onChange={(e) => setIn(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="ap-out">Clock-out</Label>
              <Input
                id="ap-out"
                type="datetime-local"
                className="min-h-11"
                value={outVal}
                onChange={(e) => setOut(e.target.value)}
              />
            </div>
          </div>
          <div>
            <Label htmlFor="ap-why">Why (required)</Label>
            <Textarea
              id="ap-why"
              autoFocus={!!fixed}
              rows={2}
              maxLength={1000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Phone died; the lead saw them on shift 8a–4p"
            />
          </div>
          {problem && <p className="text-xs text-[var(--hive-text-muted)]">{problem}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="min-h-11"
            disabled={!!problem || m.isPending}
            title={problem ?? undefined}
            onClick={() => m.mutate()}
          >
            Add punch
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
