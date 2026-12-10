// The phone's read of the team member's requests (B13): their time off, their
// give-aways and swaps, and swaps coworkers asked them to take (myRequests,
// phone-requests.functions.ts), plus the one refresh every request write
// calls. Used by requests-tab.tsx, time-off-panel.tsx, give-swap-panel.tsx and
// swap-asks.tsx (on Requests and Today).
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { myRequests } from "@/lib/scheduler/phone-requests.functions";

export function useMyRequests(orgId: string) {
  const run = useServerFn(myRequests);
  return useQuery({
    queryKey: ["my-requests", orgId],
    queryFn: () => run({ data: { organizationId: orgId } }),
  });
}

/** After a request is sent, answered or cancelled. */
export function useRequestsRefresh() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ["my-requests"] });
    void qc.invalidateQueries({ queryKey: ["my-shifts"] });
    void qc.invalidateQueries({ queryKey: ["scheduler-board"] });
  };
}

export const errText = (e: unknown) =>
  e instanceof Error && e.message ? e.message : "That didn't go through. Try again.";

export const CARD = "rounded-lg border border-[var(--hive-border)] bg-[var(--hive-surface)] p-3";
