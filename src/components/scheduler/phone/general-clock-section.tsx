// "Not with a client" time clock at the bottom of My Schedule › Today, shown
// when the agency allows non-client clock-ins (Time & pay settings). Starting
// one is blocked while any punch is open. Moved as-is from the old My
// Schedule page; GeneralTimeClock does the punching.
import { useEffect, useState } from "react";
import { ChevronUp } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useActiveShift } from "@/hooks/use-active-shift";
import { useGeneralShift } from "@/hooks/use-general-shift";
import { fmtElapsed, GeneralTimeClock } from "@/components/staff-mobile/general-time-clock";
import {
  SCHEDULE_NON_CLIENT_CLOCK_IN_TITLE,
  SCHEDULE_NON_CLIENT_HELPER,
  SCHEDULE_NON_CLIENT_SECTION,
  scheduleNonClientClockInAllowed,
} from "@/lib/scheduler/staff-clock";

export function GeneralClockSection() {
  const { data: active } = useActiveShift();
  const { shift } = useGeneralShift();
  const [open, setOpen] = useState(!!shift);
  const [now, setNow] = useState(Date.now());

  const running = !!shift;
  const hasOpenPunch = !!active || running;
  const canStart = scheduleNonClientClockInAllowed(hasOpenPunch);

  // Default to expanded when on the clock so staff see their running shift.
  useEffect(() => {
    setOpen(!!shift);
  }, [shift?.start_iso]);

  // Keep elapsed time ticking while collapsed + running.
  useEffect(() => {
    if (!shift) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [shift]);

  const elapsed = running ? fmtElapsed(now - new Date(shift!.start_iso).getTime()) : "00:00:00";

  return (
    <section className="mt-6 border-t border-border pt-5" aria-label={SCHEDULE_NON_CLIENT_SECTION}>
      <h2 className="mb-2 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
        {SCHEDULE_NON_CLIENT_SECTION}
      </h2>
      {!canStart && !running ? (
        <div className="rounded-xl border border-border bg-muted/50 px-4 py-3">
          <p className="text-[11px] text-muted-foreground">{SCHEDULE_NON_CLIENT_HELPER}</p>
        </div>
      ) : (
        <Collapsible open={open} onOpenChange={setOpen}>
          <div className="rounded-xl border border-border bg-muted/50">
            <CollapsibleTrigger asChild>
              <button
                type="button"
                className="flex w-full items-center gap-3 px-4 py-3 text-left transition active:scale-[0.99]"
                aria-label={
                  running
                    ? "Non-client time is running. Tap to manage."
                    : "Clock in for work that is not at a client's home"
                }
              >
                <span
                  aria-hidden
                  className={`inline-flex h-2.5 w-2.5 shrink-0 rounded-full ${
                    running ? "bg-emerald-500 animate-pulse" : "bg-rose-500"
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground">
                    {running ? `On the clock · ${elapsed}` : SCHEDULE_NON_CLIENT_CLOCK_IN_TITLE}
                  </p>
                  <p className="text-[11px] text-muted-foreground">{SCHEDULE_NON_CLIENT_HELPER}</p>
                </div>
                <ChevronUp
                  className={`h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-200 ${
                    open ? "" : "rotate-180"
                  }`}
                />
              </button>
            </CollapsibleTrigger>

            <CollapsibleContent>
              <div className="border-t border-border px-4 pb-4 pt-1">
                <GeneralTimeClock />
              </div>
            </CollapsibleContent>
          </div>
        </Collapsible>
      )}
    </section>
  );
}
