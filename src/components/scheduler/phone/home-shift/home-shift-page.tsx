// The Home shift page (B14, daily-notes.html › Staff phone › Sara, Johnny):
// the shift card with Clock in, then (while clocked in) Who's home, My notes
// (a section per resident home today), Group activities and the Clock out
// button that opens Before you clock out. After clock-out it lists what was
// filed. On a host-away coverage shift (code HHS) the covering staff also
// confirm the overnight (B16). Data and writes: use-home-shift.ts. No Nectar
// or AI on home notes.
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { fmtClock, fmtSpan } from "@/lib/scheduler/board-model";
import { withDrafts } from "@/lib/scheduler/home-notes";
import { CodeTag } from "@/components/scheduler/board/board-ui";
import { HomeClockIn } from "./home-clock-in";
import { COVERAGE_CODE } from "@/lib/scheduler/host-away";
import { ClockOutPanel } from "./clock-out-panel";
import { CoverageOvernight } from "./coverage-overnight";
import { FiledList, GroupActivities } from "./group-activity";
import { ResidentSection } from "./resident-section";
import { useHomeShift } from "./use-home-shift";
import { WhoHome } from "./who-home";

export function HomeShiftPage({ shiftId }: { shiftId: string }) {
  const ctl = useHomeShift(shiftId);
  const [closing, setClosing] = useState(false);
  const v = ctl.q.data;
  if (ctl.q.error)
    return (
      <div role="alert" className="mx-auto max-w-xl space-y-3 p-4 text-sm">
        <p>{ctl.q.error.message}</p>
        <Button asChild variant="outline" className="min-h-11">
          <Link to="/dashboard/schedule">Back to My Schedule</Link>
        </Button>
      </div>
    );
  if (!v || !ctl.orgId)
    return <div className="p-6 text-sm text-[var(--hive-text-muted)]">Loading your shift…</div>;

  const open = !!v.punch && !v.punch.clock_out_timestamp;
  const done = !!v.punch?.clock_out_timestamp;
  const home = v.residents.filter((r) => !r.absence);
  const entries = withDrafts(v.entries, ctl.drafts);
  const now = Date.now();
  return (
    <div className="mx-auto max-w-xl space-y-4 p-4">
      <section className="space-y-2 rounded-xl border border-[var(--hive-gold)] bg-[var(--hive-surface)] p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--hive-text-muted)]">
          Home shift
        </p>
        <h1 className="text-lg font-semibold">
          {v.shift.home_name} · {fmtSpan(v.shift)}
        </h1>
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <CodeTag code={v.shift.service_code} />
          <span>
            {done
              ? `Clocked out ${fmtClock(v.punch!.clock_out_timestamp!)}`
              : open
                ? `Clocked in ${fmtClock(v.punch!.clock_in_timestamp)}`
                : "Not clocked in"}
          </span>
        </p>
        {!v.punch && (
          <HomeClockIn
            orgId={ctl.orgId}
            shiftId={shiftId}
            homeName={v.shift.home_name}
            late={now > new Date(v.shift.starts_at).getTime() + 10 * 60_000}
          />
        )}
      </section>

      {!v.punch && (
        <p className="rounded-lg border border-[var(--hive-border)] p-3 text-sm">
          Clock in to start writing. Your punch is the timesheet that shows the home was staffed.
          Home shifts have no GPS check.
        </p>
      )}

      {open && (
        <>
          <WhoHome ctl={ctl} view={v} entries={entries} />
          <section className="space-y-3">
            <div>
              <h2 className="text-base font-semibold">My notes</h2>
              <p className="text-sm text-[var(--hive-text-muted)]">
                A section for each person home today. Pick the goals you worked on and each gets its
                own box. Agency minimum: {v.minWords} words per person. Saves as you type.
              </p>
            </div>
            {home.length ? (
              home.map((r) => (
                <ResidentSection key={r.id} ctl={ctl} view={v} resident={r} entries={entries} />
              ))
            ) : (
              <p className="text-sm text-[var(--hive-text-muted)]">No one is home today.</p>
            )}
          </section>
          <GroupActivities ctl={ctl} view={v} />
          {closing ? (
            <ClockOutPanel ctl={ctl} view={v} entries={entries} onClose={() => setClosing(false)} />
          ) : (
            <Button className="min-h-12 w-full" onClick={() => setClosing(true)}>
              Clock out
            </Button>
          )}
        </>
      )}

      {(open || done) && v.shift.service_code === COVERAGE_CODE && (
        <CoverageOvernight orgId={ctl.orgId} view={v} residents={home} />
      )}

      {done && (
        <>
          <FiledList view={v} />
          <p className="text-sm text-[var(--hive-text-muted)]">
            You're clocked out. Your lead reviews these notes.
          </p>
        </>
      )}
    </div>
  );
}
