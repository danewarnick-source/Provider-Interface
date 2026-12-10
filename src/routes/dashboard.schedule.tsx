// My Schedule: the team member phone (B12, B13), tabs Today / Schedule / Open
// shifts / Requests / Me. The page is components/scheduler/phone/my-schedule.tsx;
// this route owns the URL: ?tab=schedule|open|requests|me (Today when absent),
// ?view=month (Week when absent), ?on=YYYY-MM-DD (the day Schedule shows; today
// when absent) and ?sub=avail|give (Requests' Time off when absent).
// Notifications link here, so the URL stays /dashboard/schedule.
import { createFileRoute } from "@tanstack/react-router";
import { MySchedule, type MySchedulePlace } from "@/components/scheduler/phone/my-schedule";
import { phoneTab, type PhoneTab } from "@/lib/scheduler/phone";
import { requestsSub } from "@/lib/scheduler/phone-requests";
import { dayKey } from "@/lib/scheduler/time";

type Search = {
  tab?: Exclude<PhoneTab, "today">;
  view?: "month";
  on?: string;
  sub?: "avail" | "give";
};

function toSearch(p: MySchedulePlace, today: string): Search {
  const sub = p.tab === "requests" && p.sub !== "off" ? p.sub : undefined;
  return {
    ...(p.tab !== "today" ? { tab: p.tab } : {}),
    ...(p.view === "month" ? { view: "month" as const } : {}),
    ...(p.on !== today ? { on: p.on } : {}),
    ...(sub ? { sub } : {}),
  };
}

export const Route = createFileRoute("/dashboard/schedule")({
  head: () => ({ meta: [{ title: "My Schedule — Provider Interface" }] }),
  validateSearch: (s: Record<string, unknown>): Search => {
    const today = dayKey(new Date());
    return toSearch(
      {
        tab: phoneTab(s.tab),
        view: s.view === "month" ? "month" : "week",
        on: typeof s.on === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s.on) ? s.on : today,
        sub: requestsSub(s.sub),
      },
      today,
    );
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
    sub: requestsSub(search.sub),
  };
  const onChange = (next: Partial<MySchedulePlace>) =>
    void navigate({ search: toSearch({ ...place, ...next }, today), replace: true });
  return <MySchedule place={place} onChange={onChange} />;
}
