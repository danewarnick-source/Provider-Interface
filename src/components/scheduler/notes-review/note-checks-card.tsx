// The daily note's right column (B17): the contract check (each field ✓ or
// !, with its SOW §), then Approve as <name> only when the note is Ready
// (every check ✓ and at least one entry), or why it can't be approved yet,
// and after approval who approved it and every amendment.
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/clients/dates";
import type { NoteStatus } from "@/lib/scheduler/note-review";
import type { DailyNoteView } from "@/lib/scheduler/note-review.functions";
import type { DailyNoteCtl } from "./use-daily-note";

const WHY_NOT: Partial<Record<NoteStatus, string>> = {
  missing: "Can't approve until the items marked ! are fixed.",
  sent_back: "An entry is sent back. Approve once the staff member fixes it.",
  open: "This day's note keeps filling in as staff write. Review it once the day is over.",
  absent: "An absence day: nothing to approve. The reason is kept with the day.",
  away_not_hhs: "The person stayed somewhere else while the host was away. Not an HHS day.",
};

const day = (iso: string | null) => (iso ? formatDate(iso.slice(0, 10)) : "");

export function NoteChecksCard({ note, ctl }: { note: DailyNoteView; ctl: DailyNoteCtl }) {
  return (
    <aside className="space-y-4">
      <section className="space-y-2 rounded-xl border border-[var(--hive-border)] bg-[var(--hive-surface)] p-4">
        <h2 className="text-base font-semibold">Contract check</h2>
        <ul className="space-y-2">
          {note.checks.map((c) => (
            <li key={c.key} className="flex gap-2 text-sm">
              <span
                aria-label={c.ok ? "Met" : "Missing"}
                className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${c.ok ? "bg-[var(--hive-ok-soft)] text-[var(--hive-ok)]" : "bg-[var(--hive-danger-soft)] text-[var(--hive-danger)]"}`}
              >
                {c.ok ? "✓" : "!"}
              </span>
              <span className="min-w-0">
                <b>{c.label}</b>
                <span className="block break-words text-xs text-[var(--hive-text-muted)]">
                  {c.value}
                  {c.ref ? ` · ${c.ref}` : ""}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {note.status === "ready" && note.canEdit ? (
        <Button
          className="min-h-12 w-full"
          disabled={ctl.approve.isPending}
          onClick={() => ctl.approve.mutate()}
        >
          Approve as {note.viewerName}
        </Button>
      ) : note.status === "ready" ? (
        <p className="text-sm text-[var(--hive-text-muted)]">
          Ready. Approving needs Documentation edit access.
        </p>
      ) : note.approvedAt ? (
        <p className="text-sm">
          Approved by {note.approvedBy ?? "a lead"} on {day(note.approvedAt)}. Locked; later changes
          are amendments.
        </p>
      ) : (
        <p className="text-sm text-[var(--hive-text-muted)]">{WHY_NOT[note.status]}</p>
      )}

      {note.amendments.length ? (
        <section className="space-y-2 rounded-xl border border-[var(--hive-border)] p-4">
          <h2 className="text-base font-semibold">Amendments</h2>
          {note.amendments.map((a) => (
            <div
              key={a.at}
              className="space-y-1 border-t border-[var(--hive-border)] pt-2 text-xs first:border-t-0 first:pt-0"
            >
              <p className="font-semibold">
                {a.by_name} · {day(a.at)} · {a.reason}
              </p>
              <p className="text-[var(--hive-text-muted)]">Before: “{a.before}”</p>
            </div>
          ))}
        </section>
      ) : null}
    </aside>
  );
}
