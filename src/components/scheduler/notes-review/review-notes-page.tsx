// Review notes (B16, daily-notes.html › Office › Review notes): leads check
// yesterday's notes by noon without opening each one. Day tabs (Yesterday ·
// due noon / Today · still open, in the URL), then one table per home the
// viewer reviews (owners and agency-wide members: every RHS and host home;
// scoped managers: their assigned homes). Data: listReviewNotes.
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useCurrentOrg } from "@/hooks/use-org";
import { formatDate } from "@/lib/clients/dates";
import { listReviewNotes } from "@/lib/scheduler/note-review.functions";
import { addDaysKey, dayKey } from "@/lib/scheduler/time";
import { HomeNotesTable } from "./home-notes-table";

export type ReviewDay = "yesterday" | "today";

export function ReviewNotesPage({ day, onDay }: { day: ReviewDay; onDay: (d: ReviewDay) => void }) {
  const { data: org } = useCurrentOrg();
  const orgId = org?.organization_id;
  const today = dayKey(new Date());
  const date = day === "today" ? today : addDaysKey(today, -1);
  const load = useServerFn(listReviewNotes);
  const q = useQuery({
    enabled: !!orgId,
    queryKey: ["review-notes", orgId, date],
    queryFn: () => load({ data: { organizationId: orgId!, date } }),
  });

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold">Review notes</h1>
          <p className="text-sm text-[var(--hive-text-muted)]">
            One daily note per person, built from every staff entry that day. Check yesterday's by
            noon; today's stay open until midnight.
          </p>
        </div>
        <div
          role="tablist"
          aria-label="Day"
          className="flex gap-1 rounded-lg border border-[var(--hive-border)] p-1"
        >
          {(["yesterday", "today"] as const).map((d) => (
            <button
              key={d}
              role="tab"
              aria-selected={day === d}
              onClick={() => onDay(d)}
              className={`min-h-11 rounded-md px-3 text-sm font-semibold ${day === d ? "bg-[var(--hive-text)] text-[var(--hive-surface)]" : "text-[var(--hive-text-muted)]"}`}
            >
              {d === "yesterday" ? "Yesterday · due noon" : "Today · still open"}
            </button>
          ))}
        </div>
      </div>
      <p className="text-sm font-semibold">
        {formatDate(date, { weekday: "long", month: "short", day: "numeric", year: "numeric" })}
      </p>
      {q.error ? (
        <p role="alert" className="text-sm">
          {q.error.message}
        </p>
      ) : !q.data ? (
        <p className="text-sm text-[var(--hive-text-muted)]">Loading notes…</p>
      ) : q.data.homes.length === 0 ? (
        <p className="rounded-lg border border-[var(--hive-border)] p-4 text-sm">
          You don't review any homes yet. An owner assigns homes in Team Members › Access.
        </p>
      ) : (
        q.data.homes.map((h) => (
          <HomeNotesTable
            key={h.id}
            orgId={orgId!}
            home={h}
            date={date}
            yesterday={day === "yesterday"}
            canApprove={q.data.canApprove}
          />
        ))
      )}
    </div>
  );
}
