// "Can't make it": reason chips (Sick · Family emergency · Car trouble ·
// Other) and an optional note, sent through the existing call-out
// (callOutOfShift) so the shift shows in the lead's Needs you. The one
// call-out form: the phone's Today card and the shift page both render it.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { CALLOUT_REASONS, calloutReasonText, type CalloutReason } from "@/lib/scheduler/phone";
import { useCallOut } from "./use-phone-actions";

export function CantMakeIt({
  organizationId,
  shiftId,
  startsToday,
  onBack,
}: {
  organizationId: string;
  shiftId: string;
  /** Same-day call-outs also ask the person to phone their lead. */
  startsToday: boolean;
  onBack?: () => void;
}) {
  const [reason, setReason] = useState<CalloutReason>("Sick");
  const [note, setNote] = useState("");
  const send = useCallOut(organizationId, shiftId);
  return (
    <div className="space-y-3 rounded-lg border border-[var(--hive-border)] bg-[var(--hive-surface)] p-3">
      <p className="text-sm font-semibold">Can't make it</p>
      <div role="radiogroup" aria-label="Reason" className="flex flex-wrap gap-2">
        {CALLOUT_REASONS.map((r) => (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={reason === r}
            onClick={() => setReason(r)}
            className={`min-h-11 rounded-full border px-3 text-sm font-medium ${
              reason === r
                ? "border-[var(--hive-text)] bg-[var(--hive-text)] text-[var(--hive-surface)]"
                : "border-[var(--hive-border)] bg-[var(--hive-surface)]"
            }`}
          >
            {r}
          </button>
        ))}
      </div>
      <Textarea
        rows={2}
        aria-label="Note (optional)"
        placeholder="Note (optional)"
        value={note}
        maxLength={900}
        onChange={(e) => setNote(e.target.value)}
        className="text-sm"
      />
      <p className="text-xs text-[var(--hive-text-muted)]">
        Your lead sees it in Needs you right away and finds cover.
        {startsToday ? " Because it's today, also call your lead." : ""}
      </p>
      <div className="flex gap-2">
        <Button
          className="min-h-11"
          disabled={send.isPending}
          onClick={() => send.mutate(calloutReasonText(reason, note), { onSuccess: onBack })}
        >
          {send.isPending ? "Sending…" : "Send to my lead"}
        </Button>
        {onBack && (
          <Button variant="outline" className="min-h-11" disabled={send.isPending} onClick={onBack}>
            Back
          </Button>
        )}
      </div>
    </div>
  );
}
