// My Schedule › Requests (B13): swaps coworkers asked them to take first, then
// the sub-tabs Time off · Availability · Give away or swap. The sub-tab is
// the URL's ?sub= (routes/dashboard.schedule.tsx).
import { REQUEST_SUBS, type RequestsSub } from "@/lib/scheduler/phone-requests";
import { AvailabilityPanel } from "./availability-panel";
import { GiveSwapPanel } from "./give-swap-panel";
import { SwapAsks } from "./swap-asks";
import { TimeOffPanel } from "./time-off-panel";

export function RequestsTab({
  orgId,
  sub,
  onSub,
}: {
  orgId: string;
  sub: RequestsSub;
  onSub: (sub: RequestsSub) => void;
}) {
  return (
    <div className="space-y-4">
      <SwapAsks orgId={orgId} />
      <div
        role="tablist"
        aria-label="Requests"
        className="grid grid-cols-3 gap-1 rounded-lg border border-[var(--hive-border)] p-0.5"
      >
        {REQUEST_SUBS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={sub === t.key}
            onClick={() => onSub(t.key)}
            className={`min-h-11 rounded-md px-1 text-xs font-semibold leading-tight sm:text-sm ${sub === t.key ? "bg-[var(--hive-text)] text-[var(--hive-surface)]" : ""}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {sub === "off" ? (
        <TimeOffPanel orgId={orgId} />
      ) : sub === "avail" ? (
        <AvailabilityPanel orgId={orgId} />
      ) : (
        <GiveSwapPanel orgId={orgId} />
      )}
    </div>
  );
}
