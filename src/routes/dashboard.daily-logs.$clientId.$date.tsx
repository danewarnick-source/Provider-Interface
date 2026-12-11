// The daily note (B17) at /dashboard/daily-logs/<client>/<YYYY-MM-DD>?code=RHS|HHS:
// one client's note for one day, opened from Review notes, the client's
// Activity & notes and the "note fixed" notification. The code is optional
// (the client's home decides it). The page is
// components/scheduler/notes-review/daily-note-page.tsx.
import { createFileRoute } from "@tanstack/react-router";
import { DailyNotePage } from "@/components/scheduler/notes-review/daily-note-page";
import { redirectUnlessUuidParam } from "@/lib/route-uuid";

type Search = { code?: "RHS" | "HHS" };

export const Route = createFileRoute("/dashboard/daily-logs/$clientId/$date")({
  head: () => ({ meta: [{ title: "Daily note — Provider Interface" }] }),
  validateSearch: (s: Record<string, unknown>): Search =>
    s.code === "RHS" || s.code === "HHS" ? { code: s.code } : {},
  beforeLoad: ({ params }) => {
    redirectUnlessUuidParam(params.clientId, { fallbackTo: "/dashboard/daily-logs" });
  },
  component: DailyNoteRoute,
});

function DailyNoteRoute() {
  const { clientId, date } = Route.useParams();
  const { code } = Route.useSearch();
  return <DailyNotePage clientId={clientId} date={date} code={code} />;
}
