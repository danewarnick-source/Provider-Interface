// Today's shift card (B12): the shift under way or the next one, where, who
// else is on, and Confirm · Clock in · Details · Can't make it. Clock in opens
// the existing punch pad (client workspace, the shift's code); the punch pad's
// rules decide. A home shift (B14) clocks in here (HomeClockIn) and its
// Details and Clock out open the Home shift page. Shown on My Schedule › Today and on the staff home
// (dashboard.index.tsx). Button logic is shiftButtons in lib/scheduler/phone.ts.
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { useActiveShift } from "@/hooks/use-active-shift";
import { useCompletedPunchesToday } from "@/hooks/use-completed-punches-today";
import { useMyShifts } from "@/hooks/use-my-shifts";
import { useCurrentOrg } from "@/hooks/use-org";
import { openClockableShifts } from "@/lib/caseload-open-work";
import { fmtClock, fmtSpan } from "@/lib/scheduler/board-model";
import { hhsVisitLabel } from "@/lib/scheduler/hhs-visit";
import { isHomeShift } from "@/lib/scheduler/home-notes";
import { pickTodayShift, placeLine, shiftButtons, type MyShift } from "@/lib/scheduler/phone";
import { whoElseOn } from "@/lib/scheduler/phone.functions";
import { addDaysKey, dayKey } from "@/lib/scheduler/time";
import { staffClockOutSearch } from "@/lib/staff-clock-out";
import { CodeTag, Pill } from "@/components/scheduler/board/board-ui";
import { CantMakeIt } from "./cant-make-it";
import { HomeClockIn } from "./home-shift/home-clock-in";
import { useConfirmShifts } from "./use-phone-actions";
import { useNow } from "./use-phone-reads";

function dayLabel(iso: string, today: string): string {
  const d = dayKey(iso);
  if (d === today) return "today";
  if (d === addDaysKey(today, 1)) return "tomorrow";
  return new Date(iso).toLocaleDateString("en-US", {
    timeZone: "America/Denver",
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function AlsoOnLine({ orgId, shift }: { orgId: string; shift: MyShift }) {
  const run = useServerFn(whoElseOn);
  const q = useQuery({
    queryKey: ["who-else-on", shift.id, shift.starts_at, shift.ends_at],
    queryFn: () => run({ data: { organizationId: orgId, shiftId: shift.id } }),
  });
  if (!q.data) return null;
  const text = q.data.length
    ? `With ${q.data.map((o) => `${o.firstName} ${fmtSpan({ starts_at: o.startsAt, ends_at: o.endsAt })}`).join(", ")}`
    : "No one else on";
  return <p className="text-sm text-[var(--hive-text-muted)]">{text}</p>;
}

export function TodayCard() {
  const { data: org } = useCurrentOrg();
  const now = useNow();
  const today = dayKey(now);
  const { data: shifts, isLoading } = useMyShifts(today, addDaysKey(today, 13));
  const { data: punches = [] } = useCompletedPunchesToday();
  const { data: active } = useActiveShift();
  const [callingOut, setCallingOut] = useState(false);
  const orgId = org?.organization_id;

  if (isLoading || !orgId) {
    return (
      <section className="rounded-xl border p-4 text-sm text-[var(--hive-text-muted)]">
        Loading your shifts…
      </section>
    );
  }
  const pick = pickTodayShift(openClockableShifts(shifts ?? [], punches), now);
  if (!pick) {
    return (
      <section
        aria-label="Your next shift"
        className="rounded-xl border border-[var(--hive-border)] bg-[var(--hive-surface)] p-4"
      >
        <p className="text-sm font-semibold">Nothing scheduled in the next two weeks.</p>
        <Button asChild variant="outline" className="mt-3 min-h-11">
          <Link to="/dashboard/schedule" search={{ tab: "open" }}>
            See open shifts
          </Link>
        </Button>
      </section>
    );
  }
  const s = pick.shift;
  const code = (s.service_code ?? "").toUpperCase();
  const home = isHomeShift(s);
  const clockedIn = home
    ? active?.scheduled_shift_id === s.id
    : !!active &&
      active.client_id === s.client_id &&
      active.service_type_code?.toUpperCase() === code;
  const b = shiftButtons(s, { now, clockedIn });
  const late = now.getTime() > new Date(s.starts_at).getTime() + 10 * 60_000;
  const homePage = { to: "/dashboard/home-shift/$shiftId", params: { shiftId: s.id } } as const;
  const eyebrow = clockedIn
    ? "On the clock"
    : pick.underWay
      ? `Starts at ${fmtClock(s.starts_at)}`
      : `Next shift · ${dayLabel(s.starts_at, today)}`;

  return (
    <section
      aria-label="Your next shift"
      className={`space-y-3 rounded-xl border bg-[var(--hive-surface)] p-4 ${pick.underWay ? "border-[var(--hive-gold)]" : "border-[var(--hive-border)]"}`}
    >
      <div className="space-y-1">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--hive-text-muted)]">
          {eyebrow}
        </p>
        <h2 className="text-lg font-semibold leading-snug">
          {placeLine(s)} · {fmtSpan(s)}
        </h2>
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <CodeTag code={s.service_code} />
          {hhsVisitLabel(code, s.is_host_home) && (
            <span>{hhsVisitLabel(code, s.is_host_home)}</span>
          )}
          {s.confirmed_at && <Pill tone="ok">Confirmed ✓</Pill>}
          {s.called_out && <Pill tone="warn">Called out · your lead has been told</Pill>}
        </p>
        <AlsoOnLine orgId={orgId} shift={s} />
      </div>
      {callingOut ? (
        <CantMakeIt
          organizationId={orgId}
          shiftId={s.id}
          startsToday={dayKey(s.starts_at) === today}
          onBack={() => setCallingOut(false)}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          {clockedIn && home && (
            <Button asChild className="min-h-11">
              <Link {...homePage}>Notes and clock out</Link>
            </Button>
          )}
          {b.clockIn && home && (
            <HomeClockIn
              orgId={orgId}
              shiftId={s.id}
              homeName={s.home_name ?? "home"}
              late={late}
            />
          )}
          {clockedIn && s.client_id && (
            <Button asChild className="min-h-11">
              <Link
                to="/dashboard/workspace/$clientId"
                params={{ clientId: s.client_id }}
                search={staffClockOutSearch(code)}
              >
                Clock out
              </Link>
            </Button>
          )}
          {b.clockIn && s.client_id && (
            <Button asChild className="min-h-11">
              <Link
                to="/dashboard/workspace/$clientId"
                params={{ clientId: s.client_id }}
                search={{ tab: "clock-in", code }}
              >
                Clock in
                {late ? " (late)" : ""}
              </Link>
            </Button>
          )}
          {b.confirm && (
            <ConfirmButton orgId={orgId} shiftId={s.id} primary={!b.clockIn && !clockedIn} />
          )}
          {b.details && (
            <Button asChild variant="outline" className="min-h-11">
              {home ? (
                <Link {...homePage}>Details</Link>
              ) : (
                <Link to="/dashboard/shift/$shiftId" params={{ shiftId: s.id }}>
                  Details
                </Link>
              )}
            </Button>
          )}
          {b.cantMakeIt && (
            <Button variant="outline" className="min-h-11" onClick={() => setCallingOut(true)}>
              Can't make it
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

export function ConfirmButton({
  orgId,
  shiftId,
  primary = true,
}: {
  orgId: string;
  shiftId: string;
  primary?: boolean;
}) {
  const confirm = useConfirmShifts(orgId);
  return (
    <Button
      variant={primary ? "default" : "outline"}
      className="min-h-11"
      disabled={confirm.isPending}
      onClick={(e) => {
        e.stopPropagation();
        confirm.mutate([shiftId]);
      }}
    >
      {confirm.isPending ? "Confirming…" : "Confirm"}
    </Button>
  );
}
