// The Home shift page on the phone (B14): a team member's home shift (a home,
// no client), opened from Today, the Schedule list or the clocked-in bar.
// Clock in and out, Who's home, My notes, Group activities and Before you
// clock out. The page is components/scheduler/phone/home-shift/.
import { createFileRoute } from "@tanstack/react-router";
import { HomeShiftPage } from "@/components/scheduler/phone/home-shift/home-shift-page";

export const Route = createFileRoute("/dashboard/home-shift/$shiftId")({
  head: () => ({ meta: [{ title: "Home shift — Provider Interface" }] }),
  component: HomeShiftRoute,
});

function HomeShiftRoute() {
  const { shiftId } = Route.useParams();
  return <HomeShiftPage shiftId={shiftId} />;
}
