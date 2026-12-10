// My Schedule › Me (B13): My cards (Evidence, with Upload) and My punches
// (last 30 days, Fix it, I forgot to clock in). Notification settings are not
// here yet (Dane, Dec 10: nothing sends reminders or pushes).
import { MyCards } from "./my-cards";
import { MyPunches } from "./my-punches";

export function MeTab({ orgId }: { orgId: string }) {
  return (
    <div className="space-y-4">
      <MyCards orgId={orgId} />
      <MyPunches orgId={orgId} />
    </div>
  );
}
