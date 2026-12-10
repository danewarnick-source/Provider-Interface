// My Schedule, the team member phone (B12, B13): tabs Today / Schedule / Open
// shifts / Requests / Me. The tab, Schedule's Week / Month and the day it
// shows, and Requests' sub-tab are URL search params owned by
// routes/dashboard.schedule.tsx; this component draws the tab bar and the
// tab. Desktop shows the same page, centred.
import { CalendarDays } from "lucide-react";
import { useCurrentOrg } from "@/hooks/use-org";
import { PHONE_TABS, type PhoneTab } from "@/lib/scheduler/phone";
import type { RequestsSub } from "@/lib/scheduler/phone-requests";
import { StaffPageHeader } from "@/components/staff-mobile/staff-page-header";
import { MeTab } from "./me-tab";
import { OpenTab } from "./open-tab";
import { RequestsTab } from "./requests-tab";
import { ScheduleTab, type ScheduleView } from "./schedule-tab";
import { TodayTab } from "./today-tab";

export type MySchedulePlace = { tab: PhoneTab; view: ScheduleView; on: string; sub: RequestsSub };

export function MySchedule({
  place,
  onChange,
}: {
  place: MySchedulePlace;
  onChange: (next: Partial<MySchedulePlace>) => void;
}) {
  const { data: org } = useCurrentOrg();
  const orgId = org?.organization_id;
  return (
    <div className="mx-auto w-full max-w-xl space-y-4">
      <StaffPageHeader eyebrow="My Schedule" eyebrowIcon={CalendarDays} title="My Schedule" />
      <nav
        aria-label="My Schedule"
        role="tablist"
        className="grid grid-cols-5 gap-1 rounded-lg border border-[var(--hive-border)] p-1"
      >
        {PHONE_TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={place.tab === t.key}
            onClick={() => onChange({ tab: t.key })}
            className={`min-h-11 rounded-md px-1 text-xs font-semibold leading-tight sm:text-sm ${place.tab === t.key ? "bg-[var(--hive-text)] text-[var(--hive-surface)]" : "text-[var(--hive-text-muted)]"}`}
          >
            {t.label}
          </button>
        ))}
      </nav>
      {!orgId ? (
        <p className="text-sm text-[var(--hive-text-muted)]">Loading…</p>
      ) : place.tab === "today" ? (
        <TodayTab orgId={orgId} onOpenTab={() => onChange({ tab: "open" })} />
      ) : place.tab === "requests" ? (
        <RequestsTab orgId={orgId} sub={place.sub} onSub={(sub) => onChange({ sub })} />
      ) : place.tab === "me" ? (
        <MeTab orgId={orgId} />
      ) : place.tab === "schedule" ? (
        <ScheduleTab orgId={orgId} view={place.view} on={place.on} onChange={(n) => onChange(n)} />
      ) : (
        <OpenTab orgId={orgId} />
      )}
    </div>
  );
}
