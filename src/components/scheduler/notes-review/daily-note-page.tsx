// The daily note (B17, daily-notes.html › Office › Daily note): one client's
// note for one day and code. How <first name> was supported, the signed
// entries in time order with Send back, the contract check and Approve as
// <name>. Opened from Review notes and from the client's Activity & notes.
// Data and writes: use-daily-note.ts.
import { Link } from "@tanstack/react-router";
import { Pill, CodeTag } from "@/components/scheduler/board/board-ui";
import { formatDate } from "@/lib/clients/dates";
import { STATUS_LABEL, STATUS_TONE } from "@/lib/scheduler/note-review";
import { NoteChecksCard } from "./note-checks-card";
import { NoteEntriesCard } from "./note-entries-card";
import { NoteSummaryCard } from "./note-summary-card";
import { useDailyNote, type NoteKey } from "./use-daily-note";

export function DailyNotePage(key: NoteKey) {
  const ctl = useDailyNote(key);
  const note = ctl.q.data;
  const back = (
    <Link
      to="/dashboard/daily-logs"
      search={{}}
      className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--hive-text-muted)] hover:underline"
    >
      ← Review notes
    </Link>
  );
  if (ctl.q.error)
    return (
      <div role="alert" className="mx-auto max-w-3xl space-y-2 p-4 text-sm">
        {back}
        <p>{ctl.q.error.message}</p>
      </div>
    );
  if (!note)
    return <div className="p-6 text-sm text-[var(--hive-text-muted)]">Loading the note…</div>;
  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 p-4">
      {back}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold">
            {note.name} · {formatDate(note.date)}
          </h1>
          <p className="flex flex-wrap items-center gap-2 text-sm text-[var(--hive-text-muted)]">
            <CodeTag code={note.code} />
            {note.homeName} ·{" "}
            {note.code === "RHS"
              ? "Residential daily note: one per person per day, from every staff entry."
              : note.dayKind === "covered"
                ? "Host home · the host was away; the covering staff's entries make the note."
                : "Host home daily note, written by the host."}
          </p>
        </div>
        <Pill tone={STATUS_TONE[note.status]}>{STATUS_LABEL[note.status]}</Pill>
      </div>
      {note.absence ? (
        <p className="rounded-lg border border-[var(--hive-border)] p-3 text-sm">
          Absence day: {note.absence.reason || "no reason recorded"}
        </p>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          <NoteSummaryCard note={note} ctl={ctl} />
          <NoteEntriesCard note={note} ctl={ctl} />
        </div>
        <NoteChecksCard note={note} ctl={ctl} />
      </div>
    </div>
  );
}
