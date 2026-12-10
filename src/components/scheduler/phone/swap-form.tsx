// Swap one of their shifts with a named coworker (B13), opened under the shift
// on Requests › Give away or swap. Only coworkers who pass the rules for the
// shift are listed (swapCoworkers), first names and their hours this week.
// Ask sends askSwap; the coworker accepts first, then the lead approves.
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { askSwap, swapCoworkers } from "@/lib/scheduler/give-swap.functions";
import { errText, useRequestsRefresh } from "./use-my-requests";

export function SwapForm({
  orgId,
  shift,
  onDone,
}: {
  orgId: string;
  shift: { id: string };
  onDone: () => void;
}) {
  const list = useServerFn(swapCoworkers);
  const ask = useServerFn(askSwap);
  const refresh = useRequestsRefresh();
  const q = useQuery({
    queryKey: ["swap-coworkers", orgId, shift.id],
    queryFn: () => list({ data: { organizationId: orgId, shiftId: shift.id } }),
  });
  const send = useMutation({
    mutationFn: (toStaffId: string) =>
      ask({ data: { organizationId: orgId, shiftId: shift.id, toStaffId } }),
    onSuccess: (r) => {
      toast.success(`Sent to ${r.name}`);
      refresh();
      onDone();
    },
    onError: (e) => toast.error(errText(e)),
  });

  return (
    <div className="space-y-2 border-t border-[var(--hive-border)] pt-2">
      <p className="text-sm text-[var(--hive-text-muted)]">
        Only coworkers who are trained for this shift and free are listed. They accept first, then
        your lead approves.
      </p>
      {q.isLoading ? (
        <p className="text-sm text-[var(--hive-text-muted)]">Checking who can take it…</p>
      ) : q.error ? (
        <p className="text-sm text-[var(--hive-danger)]">{errText(q.error)}</p>
      ) : !q.data?.length ? (
        <p className="text-sm font-semibold">No one free and trained for this shift.</p>
      ) : (
        <ul className="space-y-1">
          {q.data.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2">
              <span className="text-sm">
                {c.name}
                <span className="block text-xs text-[var(--hive-text-muted)]">
                  {c.hours} h this week
                </span>
              </span>
              <Button
                variant="outline"
                className="min-h-11"
                disabled={send.isPending}
                onClick={() => send.mutate(c.id)}
              >
                Ask {c.name}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
