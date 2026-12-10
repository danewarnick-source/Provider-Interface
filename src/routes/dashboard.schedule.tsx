// My Schedule: the team member phone (B12), tabs Today / Schedule / Open
// shifts. The page is components/scheduler/phone/my-schedule.tsx; this route
// owns the URL: ?tab=schedule|open (Today when absent), ?view=month (Week when
// absent) and ?on=YYYY-MM-DD (the day Schedule shows; today when absent).
// Notifications link here, so the URL stays /dashboard/schedule.
import { createFileRoute } from "@tanstack/react-router";
import { MySchedule, type MySchedulePlace } from "@/components/scheduler/phone/my-schedule";
import { phoneTab } from "@/lib/scheduler/phone";
import { dayKey } from "@/lib/scheduler/time";

type Search = { tab?: "schedule" | "open"; view?: "month"; on?: string };

export const Route = createFileRoute("/dashboard/schedule")({
  head: () => ({ meta: [{ title: "My Schedule — Provider Interface" }] }),
  validateSearch: (s: Record<string, unknown>): Search => {
    const tab = phoneTab(s.tab);
    return {
      ...(tab !== "today" ? { tab } : {}),
      ...(s.view === "month" ? { view: "month" as const } : {}),
      ...(typeof s.on === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s.on) ? { on: s.on } : {}),
    };
  },
  component: SchedulePage,
});

function SchedulePage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const today = dayKey(new Date());
  const place: MySchedulePlace = {
    tab: phoneTab(search.tab),
    view: search.view ?? "week",
    on: search.on ?? today,
  };
  const onChange = (next: Partial<MySchedulePlace>) => {
    const p = { ...place, ...next };
    void navigate({
      search: {
        ...(p.tab !== "today" ? { tab: p.tab } : {}),
        ...(p.view === "month" ? { view: "month" as const } : {}),
        ...(p.on !== today ? { on: p.on } : {}),
      },
      replace: true,
    });
  };
  return <MySchedule place={place} onChange={onChange} />;
}
