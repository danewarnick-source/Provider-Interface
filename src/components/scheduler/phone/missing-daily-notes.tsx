// "Missing daily notes" on My Schedule › Today (B16, Q1): the host's
// host-home days in the last 30 with no daily note (listMyMissingDailyNotes),
// newest first. Each opens the HHS hub's Daily note on that day, where a late
// note is flagged backdated when it saves. Hidden when nothing is missing.
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { formatDate } from "@/lib/clients/dates";
import { listMyMissingDailyNotes } from "@/lib/daily-log-missing.functions";
import { addDaysKey, dayKey } from "@/lib/scheduler/time";

const LOOKBACK_DAYS = 30;
const SHOWN = 20;

export function MissingDailyNotes({ orgId }: { orgId: string }) {
  const load = useServerFn(listMyMissingDailyNotes);
  const today = dayKey(new Date());
  const q = useQuery({
    queryKey: ["missing-daily-notes", orgId, today],
    queryFn: () =>
      load({
        data: {
          organizationId: orgId,
          dates: Array.from({ length: LOOKBACK_DAYS }, (_, i) => addDaysKey(today, -(i + 1))),
        },
      }),
  });
  const list = [...(q.data ?? [])].sort((a, b) => b.date.localeCompare(a.date));
  if (!list.length) return null;
  return (
    <section className="space-y-3 rounded-xl border border-[var(--hive-gold)] bg-[var(--hive-surface)] p-4">
      <div>
        <h2 className="text-base font-semibold">Missing daily notes ({list.length})</h2>
        <p className="text-sm text-[var(--hive-text-muted)]">
          Last {LOOKBACK_DAYS} days. A late note is better than none; it's marked late.
        </p>
      </div>
      <ul className="space-y-2">
        {list.slice(0, SHOWN).map((m) => (
          <li key={`${m.clientId}-${m.date}`}>
            <Link
              to="/dashboard/hhs-hub/$clientId"
              params={{ clientId: m.clientId }}
              search={{ tab: "note", date: m.date }}
              className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-[var(--hive-border)] px-3 py-2 text-sm"
            >
              <span className="min-w-0 truncate">
                {formatDate(m.date)} · {m.clientFirstName}
              </span>
              <span className="shrink-0 font-semibold">Write note</span>
            </Link>
          </li>
        ))}
      </ul>
      {list.length > SHOWN ? (
        <p className="text-xs text-[var(--hive-text-muted)]">
          {list.length - SHOWN} more. Write the newest first.
        </p>
      ) : null}
    </section>
  );
}
