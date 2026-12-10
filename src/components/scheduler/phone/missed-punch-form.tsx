// "I forgot to clock in" on Me › My punches (B13): pick one of their own
// shifts from the last 30 days that has no punch (client and code come from
// it), or no shift and a client they support with one of their codes (their
// staff_assignments), then in, out and a reason. addMissedPunch saves it
// waiting for the lead's review, never approved.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useMyShifts } from "@/hooks/use-my-shifts";
import { MY_PUNCH_DAYS } from "@/lib/scheduler/my-punches";
import { addMissedPunch } from "@/lib/scheduler/my-punches.functions";
import { myClientNames } from "@/lib/scheduler/phone-requests.functions";
import { shiftWhen } from "@/lib/scheduler/late-punch";
import { placeLine } from "@/lib/scheduler/phone";
import { addDaysKey, dayKey } from "@/lib/scheduler/time";
import { PunchTimesFields } from "./punch-times-fields";
import { errText } from "./use-my-requests";

const SELECT =
  "min-h-11 w-full rounded-md border border-[var(--hive-border)] bg-transparent px-2 text-sm";

export function MissedPunchForm({
  orgId,
  punchedShifts,
  onDone,
}: {
  orgId: string;
  punchedShifts: string[];
  onDone: () => void;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const today = dayKey(new Date());
  const { data: shifts = [] } = useMyShifts(addDaysKey(today, -MY_PUNCH_DAYS), today);
  const now = Date.now();
  const options = shifts.filter(
    (s) =>
      s.client_id &&
      s.service_code &&
      new Date(s.starts_at).getTime() < now &&
      !punchedShifts.includes(s.id),
  );
  const [shiftId, setShiftId] = useState("");
  const [clientCode, setClientCode] = useState("");
  const clientNames = useServerFn(myClientNames);
  const caseload = useQuery({
    enabled: !!user?.id && !shiftId,
    queryKey: ["my-caseload-codes", orgId, user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("staff_assignments")
        .select("client_id, service_codes")
        .eq("organization_id", orgId)
        .eq("staff_id", user!.id);
      if (error) throw error;
      const names = data?.length ? await clientNames({ data: { organizationId: orgId } }) : {};
      return (data ?? []).flatMap((a) =>
        (a.service_codes ?? []).map((code) => ({
          key: `${a.client_id}|${code}`,
          label: `${names[a.client_id] || "Client"} · ${code.toUpperCase()}`,
        })),
      );
    },
  });
  const shift = options.find((s) => s.id === shiftId) ?? null;
  const [clientId, code] = clientCode ? clientCode.split("|") : [null, null];
  const send = useServerFn(addMissedPunch);
  const add = useMutation({
    mutationFn: (t: { clock_in: string; clock_out: string; reason: string }) =>
      send({
        data: {
          organization_id: orgId,
          shift_id: shift?.id ?? null,
          client_id: shift ? null : clientId,
          service_code: shift ? null : code,
          ...t,
        },
      }),
    onSuccess: () => {
      toast.success("Sent to your lead");
      void qc.invalidateQueries({ queryKey: ["my-punches"] });
      onDone();
    },
    onError: (e) => toast.error(errText(e)),
  });

  return (
    <div className="space-y-2 rounded-md border border-[var(--hive-border)] p-2">
      <p className="text-sm font-semibold">Add a missed punch</p>
      <div className="grid gap-1">
        <Label htmlFor="missed-shift">Shift</Label>
        <select
          id="missed-shift"
          className={SELECT}
          value={shiftId}
          onChange={(e) => setShiftId(e.target.value)}
        >
          <option value="">No shift (pick the client)</option>
          {options.map((s) => (
            <option key={s.id} value={s.id}>
              {shiftWhen(s)} · {placeLine(s)}
            </option>
          ))}
        </select>
      </div>
      {!shift && (
        <div className="grid gap-1">
          <Label htmlFor="missed-client">Client and code</Label>
          <select
            id="missed-client"
            className={SELECT}
            value={clientCode}
            onChange={(e) => setClientCode(e.target.value)}
          >
            <option value="">Pick one</option>
            {(caseload.data ?? []).map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      )}
      <PunchTimesFields
        key={shift?.id ?? "none"}
        id="missed"
        startIn={shift?.starts_at ?? null}
        startOut={shift?.ends_at ?? null}
        extraProblem={!shift && !clientCode ? "Pick the shift, or the client and code." : null}
        busy={add.isPending}
        sendLabel="Send to your lead"
        placeholder="e.g. Forgot to clock in; arrived at 9:05a"
        onSend={(t) => add.mutate(t)}
        onCancel={onDone}
      />
    </div>
  );
}
