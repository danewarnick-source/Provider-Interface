// The phone's shared reads: a clock that ticks each minute (so Clock in and
// Confirm appear and disappear on time) and the open shifts this person may
// take, minus the ones they passed on this device (Pass, phone.ts). Used by
// today-card.tsx, today-tab.tsx, schedule-tab.tsx and open-tab.tsx.
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/use-auth";
import { listOpenShifts } from "@/lib/scheduler/open-shifts.functions";
import { addPassed, readPassed } from "@/lib/scheduler/phone";
import { addDaysKey, dayKey, parseLocalDate } from "@/lib/scheduler/time";

/** Re-renders every minute so Clock in appears on time. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

/** This device's storage, or nothing where it's blocked (private mode, SSR). */
function safeStore() {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

/** The open shifts this person may take, minus the ones they passed on this device. */
export function useOpenShiftsForMe(orgId: string) {
  const { user } = useAuth();
  const list = useServerFn(listOpenShifts);
  // Passed this visit (kept even when storage is blocked); storage holds the rest.
  const [passed, setPassed] = useState<string[]>([]);
  const today = dayKey(new Date());
  const q = useQuery({
    queryKey: ["open-shifts", orgId, today],
    queryFn: () =>
      list({
        data: {
          organizationId: orgId,
          startIso: new Date().toISOString(),
          endIso: parseLocalDate(addDaysKey(today, 14)).toISOString(),
        },
      }),
  });
  const hidden = new Set(user?.id ? [...passed, ...readPassed(safeStore(), user.id)] : passed);
  return {
    ...q,
    shifts: (q.data?.shifts ?? []).filter((s) => !hidden.has(s.id)),
    hourlyRate: q.data?.hourlyRate ?? null,
    pass: (id: string) => {
      if (user?.id) addPassed(safeStore(), user.id, id);
      setPassed((p) => [...p, id]);
    },
  };
}
