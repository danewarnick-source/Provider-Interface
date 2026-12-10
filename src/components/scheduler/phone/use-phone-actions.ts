// The phone's two writes on the person's own shifts: Confirm / Confirm all
// (confirmMyShifts) and Can't make it (callOutOfShift, the existing call-out
// that Needs you reads). Both refresh "my shifts" and the board. Toasts carry
// no client names. Used by today-card.tsx, schedule-tab.tsx, today-tab.tsx and
// cant-make-it.tsx.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { confirmMyShifts } from "@/lib/scheduler/phone.functions";
import { callOutOfShift } from "@/lib/scheduler/callout.functions";

function useRefresh() {
  const qc = useQueryClient();
  return (shiftId?: string) => {
    void qc.invalidateQueries({ queryKey: ["my-shifts"] });
    void qc.invalidateQueries({ queryKey: ["scheduler-board"] });
    if (shiftId) void qc.invalidateQueries({ queryKey: ["callout", shiftId] });
  };
}

export function useConfirmShifts(organizationId: string | undefined) {
  const run = useServerFn(confirmMyShifts);
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (shiftIds: string[]) =>
      run({ data: { organizationId: organizationId!, shiftIds } }),
    onSuccess: (r, ids) => {
      refresh();
      toast.success(
        ids.length === 1
          ? "Confirmed"
          : `${r.confirmed} shift${r.confirmed === 1 ? "" : "s"} confirmed`,
      );
    },
    onError: (e: Error) => toast.error(e.message || "That didn't save. Try again."),
  });
}

export function useCallOut(organizationId: string | undefined, shiftId: string) {
  const run = useServerFn(callOutOfShift);
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (reason: string) =>
      run({ data: { organization_id: organizationId!, shift_id: shiftId, reason } }),
    onSuccess: () => {
      refresh(shiftId);
      toast.success("Your lead has been told.");
    },
    onError: (e: Error) => {
      // The call-out may be saved even when the notice failed; show it either way.
      refresh(shiftId);
      toast.error(e.message || "That didn't send. Call your lead.");
    },
  });
}
