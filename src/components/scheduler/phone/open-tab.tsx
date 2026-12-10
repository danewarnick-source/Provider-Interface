// My Schedule › Open shifts (B12): open shifts in the next two weeks that this
// team member passes the rules for (listOpenShifts), with hours and a pay
// estimate from their own rate. Take it = the existing claim (claimOpenShift):
// theirs at once where the home's pickups are first-come, otherwise it waits
// for the lead in Needs you. Pass hides it on this device only (phone.ts).
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { claimOpenShift } from "@/lib/scheduler/open-shifts.functions";
import { fmtSpan } from "@/lib/scheduler/board-model";
import { hoursBetween, payEstimate } from "@/lib/scheduler/phone";
import { dayKey, parseLocalDate } from "@/lib/scheduler/time";
import { CodeTag, Pill } from "@/components/scheduler/board/board-ui";
import { toastRuleWarnings } from "@/components/scheduler/shared/rule-warnings";
import { useOpenShiftsForMe } from "./use-phone-reads";

export function OpenTab({ orgId }: { orgId: string }) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const claim = useServerFn(claimOpenShift);
  const open = useOpenShiftsForMe(orgId);
  const take = useMutation({
    mutationFn: (shiftId: string) => claim({ data: { shiftId } }),
    onSuccess: (d) => {
      void qc.invalidateQueries({ queryKey: ["open-shifts"] });
      void qc.invalidateQueries({ queryKey: ["my-shifts"] });
      void qc.invalidateQueries({ queryKey: ["scheduler-board"] });
      toast.success(
        d.assigned ? "It's yours. It's on your schedule." : "Sent to your lead for approval.",
      );
      toastRuleWarnings(d);
    },
    onError: (e: Error) => toast.error(e.message || "That didn't go through. Try again."),
  });

  if (open.isLoading)
    return <p className="text-sm text-[var(--hive-text-muted)]">Finding shifts that fit you…</p>;
  if (open.error)
    return (
      <p className="text-sm text-[var(--hive-danger)]">
        Open shifts didn't load. Reload the page to try again.
      </p>
    );

  return (
    <div className="space-y-3">
      <p className="text-sm text-[var(--hive-text-muted)]">
        Only shifts in the next two weeks that you're trained for and free to work.
      </p>
      {open.shifts.length === 0 && (
        <div className="rounded-lg border border-[var(--hive-border)] bg-[var(--hive-surface)] p-4">
          <p className="text-sm font-semibold">Nothing open that fits you right now.</p>
          <p className="text-sm text-[var(--hive-text-muted)]">
            You'll get a notification when one does.
          </p>
        </div>
      )}
      {open.shifts.map((s) => {
        const hours = hoursBetween(s);
        const pay = payEstimate(open.hourlyRate, s);
        const mine = s.claim_requested_by === user?.id;
        return (
          <div
            key={s.id}
            className="space-y-2 rounded-lg border border-[var(--hive-border)] bg-[var(--hive-surface)] p-3"
          >
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--hive-text-muted)]">
              {parseLocalDate(dayKey(s.starts_at)).toLocaleDateString("en-US", {
                timeZone: "America/Denver",
                weekday: "short",
                month: "short",
                day: "numeric",
              })}
            </p>
            <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
              {s.place ?? "Open shift"} · {fmtSpan(s)} <CodeTag code={s.service_code} />
            </p>
            <p className="text-sm text-[var(--hive-text-muted)]">
              {hours} h{pay != null ? ` · about $${pay} (estimate, before overtime)` : ""}
            </p>
            {mine ? (
              <Pill tone="info">Requested · waiting for your lead</Pill>
            ) : (
              <div className="flex gap-2">
                <Button
                  className="min-h-11"
                  disabled={take.isPending}
                  onClick={() => take.mutate(s.id)}
                >
                  {take.isPending && take.variables === s.id ? "Taking…" : "Take it"}
                </Button>
                <Button
                  variant="outline"
                  className="min-h-11"
                  disabled={take.isPending}
                  onClick={() => open.pass(s.id)}
                >
                  Pass
                </Button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
