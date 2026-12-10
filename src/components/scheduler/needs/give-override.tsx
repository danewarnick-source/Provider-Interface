// "Give override" on a Needs you "Notes short · override asked" row (B14):
// the reason dialog, then giveNotesOverride (Timesheets edit), which saves
// one history entry per waiting resident on the punch. Scheduler › Time's
// History drawer shows it; the row clears.
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ReasonDialog } from "@/components/scheduler/settings/reason-dialog";
import { giveNotesOverride } from "@/lib/scheduler/punch-review.functions";

export function GiveOverrideDialog({
  orgId,
  timesheetId,
  onClose,
}: {
  orgId: string;
  timesheetId: string;
  onClose: () => void;
}) {
  const give = useServerFn(giveNotesOverride);
  const qc = useQueryClient();
  return (
    <ReasonDialog
      open
      title="Give the override"
      body="The team member's notes stay as they are. Your name and reason are saved on the punch's history and shown in Scheduler › Time."
      action="Give the override"
      onCancel={onClose}
      onConfirm={async (reason) => {
        try {
          await give({ data: { organization_id: orgId, timesheet_id: timesheetId, reason } });
          toast.success("Override given");
          void qc.invalidateQueries({ queryKey: ["needs-you"] });
          void qc.invalidateQueries({ queryKey: ["scheduler-time"] });
          return true;
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "The override didn't save. Try again.");
          return false;
        }
      }}
    />
  );
}
