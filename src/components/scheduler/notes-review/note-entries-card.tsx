// The signed entries on the daily note (B17), in time order: who wrote it,
// when, its kind (Goal / Other support / Group activity / Didn't support /
// Daily note) and goal, the text, the original when it was fixed, and Send
// back to <staff> with a reason (chips or your own). Sent back entries go to
// the writer's phone ("Sent back to you") and leave Ready until fixed.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fmtClock } from "@/lib/scheduler/board-model";
import { SEND_BACK_REASONS } from "@/lib/scheduler/note-review";
import type { DailyNoteView } from "@/lib/scheduler/note-review.functions";
import { Pill } from "@/components/scheduler/board/board-ui";
import type { DailyNoteCtl } from "./use-daily-note";

type Entry = DailyNoteView["entries"][number];
const first = (name: string) => name.split(" ")[0] || name;

function SendBackForm({
  entry,
  ctl,
  onClose,
}: {
  entry: Entry;
  ctl: DailyNoteCtl;
  onClose: () => void;
}) {
  const [why, setWhy] = useState("");
  return (
    <div className="space-y-2 rounded-lg border border-[var(--hive-border)] p-3">
      <p className="text-sm font-semibold">What needs fixing? (required)</p>
      <div className="flex flex-wrap gap-2">
        {SEND_BACK_REASONS.map((r) => (
          <Button
            key={r}
            type="button"
            size="sm"
            variant={why === r ? "default" : "outline"}
            aria-pressed={why === r}
            className="min-h-11"
            onClick={() => setWhy(r)}
          >
            {r}
          </Button>
        ))}
      </div>
      <Input
        aria-label="Or write your own reason"
        placeholder="Or write your own"
        value={SEND_BACK_REASONS.includes(why as (typeof SEND_BACK_REASONS)[number]) ? "" : why}
        onChange={(e) => setWhy(e.target.value)}
      />
      <p className="text-xs text-[var(--hive-text-muted)]">
        {first(entry.staffName)} sees it on their phone. The note leaves Ready until it's fixed.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          className="min-h-11"
          disabled={!why.trim() || ctl.sendBack.isPending}
          title={!why.trim() ? "Pick or write a reason." : undefined}
          onClick={() =>
            ctl.sendBack.mutate(
              { entryId: entry.id, reason: why.trim(), staff: first(entry.staffName) },
              { onSuccess: onClose },
            )
          }
        >
          Send back
        </Button>
        <Button variant="outline" className="min-h-11" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

export function NoteEntriesCard({ note, ctl }: { note: DailyNoteView; ctl: DailyNoteCtl }) {
  const [open, setOpen] = useState<string | null>(null);
  const list = [...note.entries].sort((a, b) => a.at.localeCompare(b.at));
  const canSend = note.canEdit && !note.approvedAt;
  return (
    <section className="space-y-3 rounded-xl border border-[var(--hive-border)] bg-[var(--hive-surface)] p-4">
      <div>
        <h2 className="text-base font-semibold">Signed entries</h2>
        <p className="text-sm text-[var(--hive-text-muted)]">
          What each staff member wrote, in time order.
        </p>
      </div>
      {list.length === 0 ? (
        <p className="text-sm text-[var(--hive-text-muted)]">No entries yet.</p>
      ) : (
        list.map((e) => (
          <article
            key={e.id}
            className="space-y-2 border-t border-[var(--hive-border)] pt-3 first:border-t-0 first:pt-0"
          >
            <p className="flex flex-wrap items-center gap-2 text-xs">
              <b className="text-sm">
                {e.staffName} · {fmtClock(e.at)}
              </b>
              <Pill tone="na">{e.kind}</Pill>
              {e.goal ? <span className="text-[var(--hive-text-muted)]">◎ {e.goal}</span> : null}
              {e.status === "approved" ? <Pill tone="info">Approved</Pill> : null}
              {e.status === "pending_staff_attestation" ? (
                <Pill tone="crit">Not signed</Pill>
              ) : null}
            </p>
            <p className="whitespace-pre-wrap text-sm">{e.narrative}</p>
            {e.originalText ? (
              <p className="text-xs text-[var(--hive-text-muted)]">
                Fixed after send-back. Original: “{e.originalText}”
              </p>
            ) : null}
            {e.status === "rejected" ? (
              <p className="text-xs font-semibold text-[var(--hive-gold)]">
                Sent back to {first(e.staffName)}: {e.denialReason ?? "No reason given"}
              </p>
            ) : null}
            {open === e.id ? (
              <SendBackForm entry={e} ctl={ctl} onClose={() => setOpen(null)} />
            ) : canSend && e.status !== "rejected" && e.status !== "approved" ? (
              <Button
                variant="outline"
                size="sm"
                className="min-h-11"
                onClick={() => setOpen(e.id)}
              >
                Send back to {first(e.staffName)}
              </Button>
            ) : null}
          </article>
        ))
      )}
    </section>
  );
}
