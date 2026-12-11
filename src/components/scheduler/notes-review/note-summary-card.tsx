// "How <first name> was supported" on the daily note (B17, Q4 / Q5).
// RHS: the lead's summary, with Draft with Nectar (a marked draft; Use draft
// copies it into the editor, and only Save summary makes it the summary) and
// Edit summary. HHS: the host's note is the summary. After approval the text
// is locked and a change is an Amend (reason + new text, the original kept).
import { useState } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { DailyNoteView } from "@/lib/scheduler/note-review.functions";
import type { DailyNoteCtl } from "./use-daily-note";

export function NoteSummaryCard({ note, ctl }: { note: DailyNoteView; ctl: DailyNoteCtl }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [amend, setAmend] = useState<{ reason: string; text: string } | null>(null);
  const approved = !!note.approvedAt;
  const live = note.entries.filter((e) => e.status !== "rejected");
  const hostText = live
    .map((e) => e.narrative.trim())
    .filter(Boolean)
    .join("\n\n");
  const shown = approved ? note.text : note.code === "HHS" ? hostText : (note.summary ?? "");
  const canWrite = note.canEdit && !approved && note.code === "RHS" && !note.absence;

  return (
    <section className="space-y-3 rounded-xl border border-[var(--hive-border)] bg-[var(--hive-surface)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">How {note.firstName} was supported</h2>
          <p className="text-sm text-[var(--hive-text-muted)]">
            {note.code === "HHS"
              ? "The host's daily note is the summary."
              : note.summaryBy
                ? `Saved by ${note.summaryBy}. The entries below stay unchanged.`
                : `Written from ${live.length} ${live.length === 1 ? "entry" : "entries"}. Draft it with Nectar or write it yourself.`}
          </p>
        </div>
        {canWrite && editing === null ? (
          <Button
            variant="outline"
            size="icon"
            className="h-10 w-10"
            aria-label="Edit summary"
            onClick={() => setEditing(note.summary ?? "")}
          >
            <Pencil className="h-4 w-4" />
          </Button>
        ) : null}
        {approved && note.canEdit && !amend ? (
          <Button variant="outline" onClick={() => setAmend({ reason: "", text: note.text })}>
            Amend
          </Button>
        ) : null}
      </div>

      {editing !== null ? (
        <div className="space-y-2">
          <Textarea
            aria-label="Summary"
            rows={7}
            autoFocus
            value={editing}
            onChange={(e) => setEditing(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              className="min-h-11"
              disabled={!editing.trim() || ctl.save.isPending}
              title={!editing.trim() ? "Write the summary first." : undefined}
              onClick={() => ctl.save.mutate(editing, { onSuccess: () => setEditing(null) })}
            >
              Save summary
            </Button>
            <Button
              variant="outline"
              className="min-h-11"
              onClick={() =>
                (editing === (note.summary ?? "") || window.confirm("Discard your changes?")) &&
                setEditing(null)
              }
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <p className="whitespace-pre-wrap text-sm">
          {shown.trim() || <span className="text-[var(--hive-text-muted)]">No summary yet.</span>}
        </p>
      )}

      {canWrite ? (
        <div className="space-y-2 rounded-lg border border-dashed border-[var(--hive-border)] p-3">
          {note.draft ? (
            <>
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--hive-gold)]">
                Draft by Nectar
              </p>
              <p className="whitespace-pre-wrap text-sm">{note.draft.text}</p>
            </>
          ) : (
            <p className="text-sm text-[var(--hive-text-muted)]">
              Nectar can combine every entry into one draft. It never adds anything that isn't in
              the entries.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              className="min-h-11"
              disabled={!live.length || ctl.draft.isPending}
              title={!live.length ? "There are no entries to draft from yet." : undefined}
              onClick={() => ctl.draft.mutate()}
            >
              {ctl.draft.isPending ? "Drafting…" : note.draft ? "Draft again" : "Draft with Nectar"}
            </Button>
            {note.draft ? (
              <Button
                variant="outline"
                className="min-h-11"
                onClick={() => setEditing(note.draft!.text)}
              >
                Use draft
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {amend ? (
        <div className="space-y-2 rounded-lg border border-[var(--hive-border)] p-3">
          <label htmlFor="amend-reason" className="text-sm font-semibold">
            Why are you amending it? (required)
          </label>
          <Input
            id="amend-reason"
            autoFocus
            value={amend.reason}
            onChange={(e) => setAmend({ ...amend, reason: e.target.value })}
          />
          <Textarea
            aria-label="Amended text"
            rows={6}
            value={amend.text}
            onChange={(e) => setAmend({ ...amend, text: e.target.value })}
          />
          <p className="text-xs text-[var(--hive-text-muted)]">
            The approved text stays on record with your amendment.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              className="min-h-11"
              disabled={!amend.reason.trim() || !amend.text.trim() || ctl.amend.isPending}
              title={!amend.reason.trim() ? "Say why you're amending it." : undefined}
              onClick={() => ctl.amend.mutate(amend, { onSuccess: () => setAmend(null) })}
            >
              Save amendment
            </Button>
            <Button
              variant="outline"
              className="min-h-11"
              onClick={() =>
                (!amend.reason.trim() || window.confirm("Discard this amendment?")) &&
                setAmend(null)
              }
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
