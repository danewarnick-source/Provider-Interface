// Swaps a coworker asked this team member to take (B13): "Ben asked you to
// take Tue 3p–11p · Accept / Decline", on Requests and Today. The answer is
// respondToSwapRequest (swap-response.functions.ts); after Accept the lead
// approves in Needs you. Shows nothing when there's nothing to answer.
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { swapAskLine } from "@/lib/scheduler/phone-requests";
import { respondToSwapRequest } from "@/lib/scheduler/swap-response.functions";
import { CARD, errText, useMyRequests, useRequestsRefresh } from "./use-my-requests";

export function SwapAsks({ orgId }: { orgId: string }) {
  const q = useMyRequests(orgId);
  const respond = useServerFn(respondToSwapRequest);
  const refresh = useRequestsRefresh();
  const answer = useMutation({
    mutationFn: (a: { id: string; accept: boolean }) =>
      respond({ data: { requestId: a.id, accept: a.accept } }),
    onSuccess: (_r, a) => {
      refresh();
      toast.success(a.accept ? "Accepted · waiting for your lead" : "Declined");
    },
    onError: (e) => toast.error(errText(e)),
  });
  const now = Date.now();
  const asks = (q.data?.asks ?? []).filter((a) => new Date(a.starts_at).getTime() > now);
  if (!asks.length) return null;
  return (
    <section aria-label="Swaps asked of you" className="space-y-2">
      {asks.map((a) => (
        <div key={a.id} className={`${CARD} border-[var(--hive-gold)] bg-[var(--hive-gold-soft)]`}>
          <p className="text-sm font-semibold">{swapAskLine(a.from, a)}</p>
          {a.place && <p className="text-xs text-[var(--hive-text-muted)]">{a.place}</p>}
          <div className="mt-2 flex gap-2">
            <Button
              className="min-h-11"
              disabled={answer.isPending}
              onClick={() => answer.mutate({ id: a.id, accept: true })}
            >
              Accept
            </Button>
            <Button
              variant="outline"
              className="min-h-11"
              disabled={answer.isPending}
              onClick={() => answer.mutate({ id: a.id, accept: false })}
            >
              Decline
            </Button>
          </div>
        </div>
      ))}
    </section>
  );
}
