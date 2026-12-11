// My Schedule › Today (B12): the office's asks and schedule changes first
// (escalation asks, B4 change cards), swaps coworkers asked them to take
// (B13), notes the lead sent back (B14, B16), the host's missing daily notes
// (B16), then today's shift card, card alerts,
// "Confirm N shifts" for the next two weeks, how many open shifts fit, and the
// "Not with a client" clock where the agency allows it.
import { Button } from "@/components/ui/button";
import { useMyShifts } from "@/hooks/use-my-shifts";
import { useTimePaySettings } from "@/hooks/use-time-pay-settings";
import { toConfirm } from "@/lib/scheduler/phone";
import { addDaysKey, dayKey } from "@/lib/scheduler/time";
import { EscalationAskCards } from "@/components/scheduler/shared/escalation-ask-cards";
import { ShiftChangeCards } from "@/components/scheduler/shared/shift-change-cards";
import { CardAlerts } from "./card-alerts";
import { GeneralClockSection } from "./general-clock-section";
import { SwapAsks } from "./swap-asks";
import { SentBack } from "./home-shift/sent-back";
import { MissingDailyNotes } from "./missing-daily-notes";
import { useNow, useOpenShiftsForMe } from "./use-phone-reads";
import { TodayCard } from "./today-card";
import { useConfirmShifts } from "./use-phone-actions";

export function TodayTab({ orgId, onOpenTab }: { orgId: string; onOpenTab: () => void }) {
  const { settings } = useTimePaySettings();
  const now = useNow();
  const today = dayKey(now);
  const { data: shifts = [] } = useMyShifts(today, addDaysKey(today, 13));
  const pending = toConfirm(shifts, now);
  const confirm = useConfirmShifts(orgId);
  const open = useOpenShiftsForMe(orgId);

  return (
    <div className="space-y-4">
      <EscalationAskCards organizationId={orgId} />
      <ShiftChangeCards organizationId={orgId} />
      <SwapAsks orgId={orgId} />
      <SentBack orgId={orgId} />
      <MissingDailyNotes orgId={orgId} />
      <TodayCard />
      <CardAlerts organizationId={orgId} />
      {pending.length > 0 && (
        <div className="flex items-center gap-3 rounded-lg border border-[var(--hive-border)] bg-[var(--hive-surface)] p-3">
          <p className="min-w-0 flex-1 text-sm font-semibold">
            Confirm {pending.length} shift{pending.length === 1 ? "" : "s"} in the next two weeks
          </p>
          <Button
            className="min-h-11"
            disabled={confirm.isPending}
            onClick={() => confirm.mutate(pending)}
          >
            Confirm all
          </Button>
        </div>
      )}
      {open.shifts.length > 0 && (
        <div className="flex items-center gap-3 rounded-lg border border-[var(--hive-border)] bg-[var(--hive-surface)] p-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">
              {open.shifts.length} open shift{open.shifts.length === 1 ? "" : "s"} you could take
            </p>
            <p className="text-xs text-[var(--hive-text-muted)]">
              Only shifts you're trained for and free to work.
            </p>
          </div>
          <Button variant="outline" className="min-h-11" onClick={onOpenTab}>
            See open shifts
          </Button>
        </div>
      )}
      {settings.allow_non_client_clockins && <GeneralClockSection />}
    </div>
  );
}
