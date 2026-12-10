// Clock in to a home shift (B14), on Today's card and the Home shift page.
// clockInHomeShift runs the shared shift guard; a refused clock-in shows its
// one line, and a rule set to "Needs a reason" asks for the reason here and
// tries again with it. Success: "Clocked in · <home>" and the Home shift page.
import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toastRuleWarnings } from "@/components/scheduler/shared/rule-warnings";
import { clockInHomeShift } from "@/lib/scheduler/home-shift.functions";

export function HomeClockIn({
  orgId,
  shiftId,
  homeName,
  late,
}: {
  orgId: string;
  shiftId: string;
  homeName: string;
  late?: boolean;
}) {
  const run = useServerFn(clockInHomeShift);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<string[] | null>(null);
  const [reason, setReason] = useState("");

  async function go(withReason: string | null) {
    setBusy(true);
    try {
      const r = await run({ data: { organizationId: orgId, shiftId, reason: withReason } });
      if (!r.ok) {
        if (r.reasonLines.length && !withReason) return setAsk(r.reasonLines);
        return void toast.error(r.refusal);
      }
      toastRuleWarnings(r);
      toast.success(`Clocked in · ${homeName}`);
      setAsk(null);
      void qc.invalidateQueries({ queryKey: ["active-shift"] });
      void qc.invalidateQueries({ queryKey: ["home-shift"] });
      void navigate({ to: "/dashboard/home-shift/$shiftId", params: { shiftId } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Clock in didn't go through. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (ask)
    return (
      <div className="w-full space-y-2 rounded-lg border border-[var(--hive-border)] p-3">
        <p className="text-sm font-semibold">Add a reason to clock in</p>
        <ul className="list-disc pl-5 text-sm">
          {ask.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
        <Textarea
          aria-label="Reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={2}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            className="min-h-11"
            disabled={busy || reason.trim().length < 3}
            title={reason.trim().length < 3 ? "Say why, so the record shows it." : undefined}
            onClick={() => void go(reason.trim())}
          >
            Clock in with this reason
          </Button>
          <Button variant="outline" className="min-h-11" onClick={() => setAsk(null)}>
            Cancel
          </Button>
        </div>
      </div>
    );
  return (
    <Button className="min-h-11" disabled={busy} onClick={() => void go(null)}>
      {busy ? "Clocking in…" : `Clock in${late ? " (late)" : ""}`}
    </Button>
  );
}
