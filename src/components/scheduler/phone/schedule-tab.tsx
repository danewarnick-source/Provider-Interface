// My Schedule › Schedule (B12): the team member's published shifts by Week or
// Month, Confirm all for the range's unconfirmed shifts, and (kept for B13)
// Request time off with their requests. Week / Month and the day shown live in
// the URL (view, on); the route passes them in. Month shows a count per day;
// tapping a day opens that week.
import { CalendarOff, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMyShifts } from "@/hooks/use-my-shifts";
import { monthCells, toConfirm, type MyShift } from "@/lib/scheduler/phone";
import { hhsVisitLabel } from "@/lib/scheduler/hhs-visit";
import { addDaysKey, dayKey, parseLocalDate, weekStartKey } from "@/lib/scheduler/time";
import { HhsExplainerBanner } from "@/components/scheduler/shared/hhs-explainer-banner";
import { RequestTimeOffDialog } from "@/components/scheduler/shared/request-time-off-dialog";
import { MyTimeOffPanel } from "./my-time-off-panel";
import { ScheduleRow } from "./schedule-row";
import { useNow } from "./use-phone-reads";
import { useConfirmShifts } from "./use-phone-actions";

export type ScheduleView = "week" | "month";

const fmt = (ymd: string, o: Intl.DateTimeFormatOptions) =>
  parseLocalDate(ymd).toLocaleDateString("en-US", { timeZone: "America/Denver", ...o });

function rangeOf(view: ScheduleView, on: string): { from: string; to: string; label: string } {
  if (view === "week") {
    const from = weekStartKey(on);
    const to = addDaysKey(from, 6);
    return {
      from,
      to,
      label: `${fmt(from, { month: "short", day: "numeric" })} – ${fmt(to, { month: "short", day: "numeric" })}`,
    };
  }
  const cells = monthCells(on).filter((d): d is string => !!d);
  return { from: cells[0]!, to: cells.at(-1)!, label: fmt(on, { month: "long", year: "numeric" }) };
}

function step(view: ScheduleView, on: string, dir: -1 | 1): string {
  if (view === "week") return addDaysKey(on, dir * 7);
  const first = `${on.slice(0, 7)}-01`;
  return dir === 1
    ? addDaysKey(monthCells(first).at(-1)!, 1)
    : `${addDaysKey(first, -1).slice(0, 7)}-01`;
}

export function ScheduleTab({
  orgId,
  view,
  on,
  onChange,
}: {
  orgId: string;
  view: ScheduleView;
  on: string;
  onChange: (next: { view: ScheduleView; on: string }) => void;
}) {
  const now = useNow();
  const today = dayKey(now);
  const r = rangeOf(view, on);
  const { data: shifts = [], isLoading } = useMyShifts(r.from, r.to);
  const confirm = useConfirmShifts(orgId);
  const pending = toConfirm(shifts, now);
  const byDay = (d: string) => shifts.filter((s) => dayKey(s.starts_at) === d);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            className="h-11 w-11"
            aria-label={`Previous ${view}`}
            onClick={() => onChange({ view, on: step(view, on, -1) })}
          >
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <h2 className="min-w-32 text-center text-base font-semibold">{r.label}</h2>
          <Button
            variant="outline"
            size="icon"
            className="h-11 w-11"
            aria-label={`Next ${view}`}
            onClick={() => onChange({ view, on: step(view, on, 1) })}
          >
            <ChevronRight className="h-5 w-5" />
          </Button>
        </div>
        <div
          role="tablist"
          aria-label="Schedule range"
          className="flex rounded-lg border border-[var(--hive-border)] p-0.5"
        >
          {(["week", "month"] as const).map((v) => (
            <button
              key={v}
              role="tab"
              aria-selected={view === v}
              onClick={() => onChange({ view: v, on })}
              className={`min-h-10 rounded-md px-3 text-sm font-semibold capitalize ${view === v ? "bg-[var(--hive-text)] text-[var(--hive-surface)]" : ""}`}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {pending.length > 0 && (
          <Button
            className="min-h-11"
            disabled={confirm.isPending}
            onClick={() => confirm.mutate(pending)}
          >
            Confirm all ({pending.length})
          </Button>
        )}
        {on !== today && (
          <Button
            variant="outline"
            className="min-h-11"
            onClick={() => onChange({ view, on: today })}
          >
            Back to today
          </Button>
        )}
        <RequestTimeOffDialog
          trigger={
            <Button variant="outline" className="min-h-11">
              <CalendarOff className="mr-1 h-4 w-4" /> Request time off
            </Button>
          }
        />
      </div>
      {shifts.some((s) => hhsVisitLabel(s.service_code, s.is_host_home)) && <HhsExplainerBanner />}
      {isLoading ? (
        <p className="text-sm text-[var(--hive-text-muted)]">Loading your schedule…</p>
      ) : view === "week" ? (
        <WeekList from={r.from} today={today} byDay={byDay} orgId={orgId} now={now} />
      ) : (
        <MonthGrid
          on={on}
          today={today}
          byDay={byDay}
          onPick={(d) => onChange({ view: "week", on: d })}
        />
      )}
      <MyTimeOffPanel />
    </div>
  );
}

function WeekList({
  from,
  today,
  byDay,
  orgId,
  now,
}: {
  from: string;
  today: string;
  byDay: (d: string) => MyShift[];
  orgId: string;
  now: Date;
}) {
  return (
    <div className="space-y-3">
      {Array.from({ length: 7 }, (_, i) => addDaysKey(from, i)).map((d) => {
        const list = byDay(d);
        return (
          <section
            key={d}
            aria-label={fmt(d, { weekday: "long", month: "short", day: "numeric" })}
            className="space-y-2"
          >
            <h3
              className={`text-xs font-semibold uppercase tracking-wide ${d === today ? "text-[var(--hive-text)]" : "text-[var(--hive-text-muted)]"}`}
            >
              {fmt(d, { weekday: "short", month: "short", day: "numeric" })}
              {d === today ? " · today" : ""}
            </h3>
            {list.length ? (
              list.map((s) => <ScheduleRow key={s.id} s={s} orgId={orgId} now={now} />)
            ) : (
              <p className="text-sm text-[var(--hive-text-muted)]">Off</p>
            )}
          </section>
        );
      })}
    </div>
  );
}

function MonthGrid({
  on,
  today,
  byDay,
  onPick,
}: {
  on: string;
  today: string;
  byDay: (d: string) => MyShift[];
  onPick: (d: string) => void;
}) {
  return (
    <div className="grid grid-cols-7 gap-1">
      {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
        <div key={i} className="text-center text-xs font-bold text-[var(--hive-text-muted)]">
          {d}
        </div>
      ))}
      {monthCells(on).map((d, i) => {
        if (!d) return <div key={`b${i}`} />;
        const n = byDay(d).length;
        return (
          <button
            key={d}
            type="button"
            onClick={() => onPick(d)}
            aria-label={`${fmt(d, { month: "long", day: "numeric" })}: ${n} shift${n === 1 ? "" : "s"}`}
            className={`flex min-h-12 flex-col items-start rounded-md border p-1 text-left text-xs ${d === today ? "border-[var(--hive-gold)]" : "border-[var(--hive-border)]"}`}
          >
            <b>{Number(d.slice(8))}</b>
            {n > 0 && (
              <span className="mt-auto rounded bg-[var(--hive-muted-surface)] px-1">{n}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
