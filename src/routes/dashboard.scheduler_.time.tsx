// Scheduler › Time (B9). This file reads the week (?week=, any day in it) and
// the filter chip (?show=) from the URL and sends people without scheduling
// access back to the dashboard; the screen is
// components/scheduler/time/time-page.tsx.
import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useAccess } from "@/hooks/use-access";
import { TimePage, type TimeSearch } from "@/components/scheduler/time/time-page";
import { isTimeFilter } from "@/lib/scheduler/time-punches";

export const Route = createFileRoute("/dashboard/scheduler_/time")({
  head: () => ({ meta: [{ title: "Time — Provider Interface" }] }),
  validateSearch: (s: Record<string, unknown>): TimeSearch => ({
    week: typeof s.week === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s.week) ? s.week : undefined,
    show: isTimeFilter(s.show) ? s.show : undefined,
  }),
  component: TimeRoute,
});

function TimeRoute() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const access = useAccess();
  if (access.isLoading)
    return <p className="p-8 text-sm text-[var(--hive-text-muted)]">Loading…</p>;
  if (!access.canCategory("scheduling", "view")) return <Navigate to="/dashboard" replace />;
  return (
    <TimePage
      search={search}
      onSearch={(p) => navigate({ search: (prev) => ({ ...prev, ...p }), replace: true })}
    />
  );
}
