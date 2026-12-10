// Scheduler › Time (/dashboard/scheduler/time, B9; the demo's vTime): the
// week's punches (Sunday to Saturday), one row each (punch-row.tsx), with
// filter chips (kept in the URL by the route), the week's hours (rows added
// up, never re-rounded), Add a punch, and a row's History drawer with Fix
// this punch. Approve fix / Ask for more detail are Needs you's actions
// (reviewPunchFix). The page also loads the board for the week so a shift
// link opens the same shift drawer as on the board.
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAccess } from "@/hooks/use-access";
import { useCurrentOrg } from "@/hooks/use-org";
import { fmtDay } from "@/lib/scheduler/auth-outlook";
import { weekDays } from "@/lib/scheduler/board-model";
import { addDaysKey, dayKey, parseLocalDate, weekStartKey } from "@/lib/scheduler/time";
import { loadTimeWeek } from "@/lib/scheduler/time-load";
import {
  fmtHours,
  matchesFilter,
  punchPills,
  totalHours,
  TIME_FILTER_LABEL,
  TIME_FILTERS,
  type TimeFilter,
} from "@/lib/scheduler/time-punches";
import { BoardProvider } from "@/components/scheduler/board/board-context";
import { BoardDrawers } from "@/components/scheduler/board/board-drawers";
import { useBoardValue } from "@/components/scheduler/board/use-board-value";
import { useNeedsActions } from "@/components/scheduler/needs/use-needs-actions";
import { ReasonDialog } from "@/components/scheduler/settings/reason-dialog";
import { AddPunchDialog } from "./add-punch-dialog";
import { PunchHistoryDrawer } from "./punch-history-drawer";
import { PunchRow } from "./punch-row";

export type TimeSearch = { week?: string; show?: TimeFilter };

export function TimePage({
  search,
  onSearch,
}: {
  search: TimeSearch;
  onSearch: (p: TimeSearch) => void;
}) {
  const orgId = useCurrentOrg().data?.organization_id;
  const canFix = useAccess().canCategory("timesheets", "edit");
  const week = weekStartKey(search.week ?? dayKey(new Date()));
  const range = useMemo(
    () => ({
      from: week,
      to: addDaysKey(week, 6),
      startIso: parseLocalDate(week).toISOString(),
      endIso: parseLocalDate(addDaysKey(week, 7)).toISOString(),
    }),
    [week],
  );
  const { board, panel, error } = useBoardValue(orgId, range, range, weekDays(week));
  const q = useQuery({
    queryKey: ["scheduler-time", orgId, week],
    enabled: !!orgId,
    queryFn: () => loadTimeWeek(orgId!, range),
  });
  const act = useNeedsActions(orgId ?? "");
  const [historyId, setHistory] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const now = new Date();
  const rows = (q.data?.punches ?? []).map((p) => ({
    p,
    pills: punchPills(
      p,
      p.scheduled_shift_id ? (q.data?.shiftStart[p.scheduled_shift_id] ?? null) : null,
      now,
    ),
  }));
  const shown = rows.filter((r) => matchesFilter(r.pills, search.show));
  const count = (f: TimeFilter) => rows.filter((r) => matchesFilter(r.pills, f)).length;
  const open = rows.find((r) => r.p.id === historyId)?.p;
  const fail = q.error ?? error;
  const step = (d: number) => onSearch({ week: d ? addDaysKey(week, 7 * d) : undefined });
  const chip = (f: TimeFilter | undefined, label: string) => (
    <button
      key={f ?? "all"}
      type="button"
      aria-pressed={search.show === f}
      onClick={() => onSearch({ show: f })}
      className={`min-h-11 rounded-full border px-3 text-sm font-semibold ${
        search.show === f
          ? "border-[var(--hive-ink)] bg-[var(--hive-ink)] text-white"
          : "border-[var(--hive-border)]"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="mx-auto max-w-[1500px] space-y-3 px-3 py-4 sm:px-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              className="h-11 w-11"
              aria-label="Previous week"
              onClick={() => step(-1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <h1 className="px-2 text-xl font-extrabold">
              Time · {fmtDay(week).replace(/, \d{4}$/, "")} – {fmtDay(addDaysKey(week, 6))}
            </h1>
            <Button
              variant="outline"
              size="icon"
              className="h-11 w-11"
              aria-label="Next week"
              onClick={() => step(1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button variant="ghost" className="min-h-11" onClick={() => step(0)}>
              This week
            </Button>
          </div>
          <p className="mt-1 text-sm text-[var(--hive-text-muted)]">
            Team members fix their own punches with a reason. Fixes wait for your approval, and the
            original and the fix both stay on record.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" className="min-h-11">
            <Link to="/dashboard/scheduler" search={{ week }}>
              ‹ Back to the board
            </Link>
          </Button>
          <Button
            className="min-h-11"
            disabled={!canFix || !board}
            title={canFix ? undefined : "Needs Timesheets edit access."}
            onClick={() => setAdding(true)}
          >
            Add a punch
          </Button>
        </div>
      </div>
      {fail ? (
        <p className="text-sm text-[var(--hive-danger)]">
          Time didn't load: {fail.message}. Reload the page to try again.
        </p>
      ) : !board || q.isLoading ? (
        <p className="text-sm text-[var(--hive-text-muted)]">Loading the week's punches…</p>
      ) : (
        <BoardProvider value={board}>
          <section className="rounded-xl border border-[var(--hive-border)] bg-[var(--hive-surface)]">
            <div className="flex flex-wrap gap-2 border-b border-[var(--hive-border)] p-3">
              {chip(undefined, `All · ${rows.length}`)}
              {TIME_FILTERS.map((f) => chip(f, `${TIME_FILTER_LABEL[f]} · ${count(f)}`))}
            </div>
            {shown.length ? (
              <ul>
                {shown.map((r) => (
                  <PunchRow
                    key={r.p.id}
                    p={r.p}
                    name={q.data?.names[r.p.staff_id] ?? "Team member"}
                    pills={r.pills}
                    act={act}
                    canFix={canFix}
                    onOpen={() => setHistory(r.p.id)}
                  />
                ))}
              </ul>
            ) : (
              <p className="px-4 py-6 text-sm text-[var(--hive-text-muted)]">
                {rows.length
                  ? "No punches of this kind this week. Pick All to see the rest."
                  : "No punches this week. Punches show here as team members clock in."}
              </p>
            )}
            <p className="border-t border-[var(--hive-border)] px-4 py-3 text-sm">
              <b>{fmtHours(totalHours(shown.map((r) => r.p)))}</b>{" "}
              <span className="text-xs text-[var(--hive-text-muted)]">
                for the {shown.length} punch{shown.length === 1 ? "" : "es"} shown. Quarter-hour
                codes round each punch to the nearest quarter hour; totals are added up, never
                rounded. Daily-rate codes show plain hours.
              </span>
            </p>
          </section>
          <BoardDrawers panel={panel} />
          {open && orgId && (
            <PunchHistoryDrawer
              orgId={orgId}
              punch={open}
              names={q.data?.names ?? {}}
              canFix={canFix}
              onClose={() => setHistory(null)}
            />
          )}
          {adding && <AddPunchDialog onClose={() => setAdding(false)} />}
          <ReasonDialog
            key={act.ask?.title}
            open={!!act.ask}
            title={act.ask?.title ?? ""}
            body={act.ask?.body ?? ""}
            action={act.ask?.action ?? ""}
            onCancel={act.closeAsk}
            onConfirm={(r) => act.ask?.run(r) ?? Promise.resolve(false)}
          />
        </BoardProvider>
      )}
    </div>
  );
}
