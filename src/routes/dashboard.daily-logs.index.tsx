// Review notes (B16) at /dashboard/daily-logs: the lead's screen for checking
// each home's daily notes. ?day=today shows today (yesterday when absent).
// Team members on the staff view have no Review notes: they land on My
// Schedule, where sent-back and missing notes live. The page is
// components/scheduler/notes-review/review-notes-page.tsx.
import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useEffectiveView } from "@/hooks/use-effective-view";
import { ReviewNotesPage } from "@/components/scheduler/notes-review/review-notes-page";

type Search = { day?: "today" };

export const Route = createFileRoute("/dashboard/daily-logs/")({
  head: () => ({ meta: [{ title: "Review notes — Provider Interface" }] }),
  validateSearch: (s: Record<string, unknown>): Search =>
    s.day === "today" ? { day: "today" } : {},
  component: ReviewNotesRoute,
});

function ReviewNotesRoute() {
  const { effective } = useEffectiveView();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  if (effective !== "admin") return <Navigate to="/dashboard/schedule" replace />;
  return (
    <ReviewNotesPage
      day={search.day ?? "yesterday"}
      onDay={(d) => void navigate({ search: d === "today" ? { day: "today" } : {}, replace: true })}
    />
  );
}
