// One row on Scheduler › Time (B9): team member, the shift (opens its drawer
// when it's on the loaded week, else links to that week on the board;
// "Unscheduled" when the punch has no shift), the original in and out with a
// fix beside it, hours (time-punches.ts punchHours), status pills, and on a
// Fix waiting row Approve fix / Ask for more detail (reviewPunchFix through
// Needs you's actions). The row opens the History drawer; buttons inside stop
// propagation. Stacks as a card under 640 px.
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { fmtClock } from "@/lib/scheduler/board-model";
import { fmtHours, punchHours, type PunchPill, type TimePunch } from "@/lib/scheduler/time-punches";
import { dayKey, weekStartKey } from "@/lib/scheduler/time";
import { CodeTag, Pill } from "@/components/scheduler/board/board-ui";
import { useBoard } from "@/components/scheduler/board/board-context";
import { placeLabel } from "@/components/scheduler/board/shift-chip";
import type { NeedsActions } from "@/components/scheduler/needs/use-needs-actions";

const dow = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", {
    timeZone: "America/Denver",
    weekday: "short",
    month: "short",
    day: "numeric",
  });

function ShiftCell({ p }: { p: TimePunch }) {
  const b = useBoard();
  if (!p.scheduled_shift_id)
    return (
      <span>
        Unscheduled · <CodeTag code={p.service_type_code} />
      </span>
    );
  const s = b.shifts.find((x) => x.id === p.scheduled_shift_id);
  if (!s)
    return (
      <Link
        to="/dashboard/scheduler"
        search={{ week: weekStartKey(dayKey(p.clock_in_timestamp)) }}
        onClick={(e) => e.stopPropagation()}
        className="font-semibold text-[var(--hive-info)] underline"
      >
        Open that week on the board
      </Link>
    );
  return (
    <button
      type="button"
      className="text-left font-semibold text-[var(--hive-info)] underline"
      onClick={(e) => {
        e.stopPropagation();
        b.open({ kind: "shift", id: s.id });
      }}
    >
      {fmtClock(s.starts_at)}–{fmtClock(s.ends_at)} · {placeLabel(b, s)}{" "}
      <CodeTag code={s.service_code} />
    </button>
  );
}

const Fix = ({ iso }: { iso: string | null }) =>
  iso ? (
    <span className="ml-1 font-semibold text-[var(--hive-info)]">{fmtClock(iso)} fix</span>
  ) : null;

export function PunchRow({
  p,
  name,
  pills,
  act,
  canFix,
  onOpen,
}: {
  p: TimePunch;
  name: string;
  pills: PunchPill[];
  act: NeedsActions;
  canFix: boolean;
  onOpen: () => void;
}) {
  const waiting = pills[0]?.key === "fix_waiting";
  const off = canFix ? undefined : "Needs Timesheets edit access.";
  const changedIn = p.corrected_clock_in && p.corrected_clock_in !== p.clock_in_timestamp;
  const changedOut = p.corrected_clock_out && p.corrected_clock_out !== p.clock_out_timestamp;
  return (
    <li
      onClick={onOpen}
      className="grid cursor-pointer gap-1 border-t border-[var(--hive-border)] px-4 py-3 text-sm first:border-t-0 hover:bg-[var(--hive-hover)] sm:grid-cols-[1.2fr_1.6fr_1fr_1fr_70px_1.3fr_auto] sm:items-center sm:gap-3"
    >
      <div>
        <b>{name}</b>
        <div className="text-xs text-[var(--hive-text-muted)]">{dow(p.clock_in_timestamp)}</div>
      </div>
      <div>
        <ShiftCell p={p} />
      </div>
      <div className="font-mono">
        <span className="text-xs text-[var(--hive-text-muted)] sm:hidden">In </span>
        {fmtClock(p.clock_in_timestamp)}
        {changedIn && <Fix iso={p.corrected_clock_in} />}
      </div>
      <div className="font-mono">
        <span className="text-xs text-[var(--hive-text-muted)] sm:hidden">Out </span>
        {p.clock_out_timestamp ? fmtClock(p.clock_out_timestamp) : "—"}
        {changedOut && <Fix iso={p.corrected_clock_out} />}
      </div>
      <div className="font-mono sm:text-right">{fmtHours(punchHours(p))}</div>
      <div className="flex flex-wrap gap-1">
        {pills.map((x) => (
          <Pill key={x.key} tone={x.tone}>
            {x.label}
          </Pill>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {waiting && (
          <>
            <Button
              className="min-h-11"
              disabled={!!off || act.busy === p.id}
              title={off}
              onClick={(e) => {
                e.stopPropagation();
                void act.approveFix(p.id, p.id);
              }}
            >
              Approve fix
            </Button>
            <Button
              variant="outline"
              className="min-h-11"
              disabled={!!off || act.busy === p.id}
              title={off}
              onClick={(e) => {
                e.stopPropagation();
                act.moreDetail(p.id, p.id);
              }}
            >
              Ask for more detail
            </Button>
          </>
        )}
      </div>
    </li>
  );
}
