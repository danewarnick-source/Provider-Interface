// Requests › Availability (B13): the days they can't work, every other weekend
// off (starting this weekend or next), and the most hours they want a week.
// Save takes effect at once (saveMyAvailability): the board greys those days
// and scheduling them there warns; their lead is told. Reads their own
// staff_availability row (RLS: own row).
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { fmtDay } from "@/lib/scheduler/auth-outlook";
import {
  availabilityOf,
  availabilityProblem,
  NO_AVAILABILITY,
  nextSaturday,
  WEEKDAY_LONG,
  type Availability,
} from "@/lib/scheduler/availability";
import { saveMyAvailability } from "@/lib/scheduler/availability.functions";
import { addDaysKey, dayKey } from "@/lib/scheduler/time";
import { CARD, errText } from "./use-my-requests";

const MAX_CHOICES: Array<number | null> = [null, 24, 32, 40, 48];

function Seg<T>({
  label,
  value,
  options,
  onPick,
}: {
  label: string;
  value: T;
  options: Array<{ v: T; text: string }>;
  onPick: (v: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1">
      {options.map((o) => (
        <button
          key={o.text}
          type="button"
          role="radio"
          aria-checked={value === o.v}
          onClick={() => onPick(o.v)}
          className={`min-h-11 rounded-md border px-3 text-sm font-semibold ${value === o.v ? "border-[var(--hive-text)] bg-[var(--hive-text)] text-[var(--hive-surface)]" : "border-[var(--hive-border)]"}`}
        >
          {o.text}
        </button>
      ))}
    </div>
  );
}

export function AvailabilityPanel({ orgId }: { orgId: string }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const today = dayKey(new Date());
  const sat = nextSaturday(today);
  const q = useQuery({
    enabled: !!user?.id,
    queryKey: ["my-availability", orgId, user?.id],
    queryFn: async (): Promise<Availability> => {
      const { data, error } = await supabase
        .from("staff_availability")
        .select("unavailable_weekdays, off_weekend_start, max_hours_week")
        .eq("organization_id", orgId)
        .eq("staff_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return data ? availabilityOf(data) : NO_AVAILABILITY;
    },
  });
  const [a, setA] = useState<Availability>(NO_AVAILABILITY);
  useEffect(() => {
    if (q.data) setA(q.data);
  }, [q.data]);
  const save = useServerFn(saveMyAvailability);
  const saving = useMutation({
    mutationFn: () =>
      save({
        data: {
          organizationId: orgId,
          unavailableWeekdays: [...a.unavailableWeekdays],
          offWeekendStart: a.offWeekendStart,
          maxHoursWeek: a.maxHoursWeek,
        },
      }),
    onSuccess: () => {
      toast.success("Saved. Your lead sees it on the board.");
      void qc.invalidateQueries({ queryKey: ["my-availability"] });
    },
    onError: (e) => toast.error(errText(e)),
  });
  const problem = availabilityProblem(a);
  const toggleDay = (d: number, off: boolean) =>
    setA((cur) => ({
      ...cur,
      unavailableWeekdays: off
        ? [...new Set([...cur.unavailableWeekdays, d])].sort()
        : cur.unavailableWeekdays.filter((x) => x !== d),
    }));
  const starts = [a.offWeekendStart, sat, addDaysKey(sat, 7)].filter(
    (d, i, all): d is string => !!d && all.indexOf(d) === i,
  );

  if (q.isLoading) return <p className="text-sm text-[var(--hive-text-muted)]">Loading…</p>;
  return (
    <div className="space-y-3">
      <section className={`${CARD} space-y-2`} aria-label="Days you can work">
        <h2 className="text-base font-semibold">Days you can work</h2>
        <p className="text-sm text-[var(--hive-text-muted)]">
          Your lead sees this on the board. You can still be asked; a shift on a day you can't work
          shows a warning.
        </p>
        {WEEKDAY_LONG.map((name, d) => (
          <div key={name} className="flex items-center justify-between gap-2">
            <span className="text-sm">{name}</span>
            <Seg
              label={name}
              value={a.unavailableWeekdays.includes(d)}
              options={[
                { v: false, text: "Can work" },
                { v: true, text: "Can't" },
              ]}
              onPick={(off) => toggleDay(d, off)}
            />
          </div>
        ))}
      </section>
      <section className={`${CARD} space-y-3`} aria-label="Weekends and hours">
        <div className="space-y-1">
          <p className="text-sm font-semibold">Every other weekend off</p>
          <Seg
            label="Every other weekend off"
            value={a.offWeekendStart}
            options={[
              { v: null, text: "No" },
              ...starts.map((d) => ({
                v: d,
                text: `From ${d === sat ? "this weekend" : fmtDay(d)}`,
              })),
            ]}
            onPick={(v) => setA((cur) => ({ ...cur, offWeekendStart: v }))}
          />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-semibold">Most hours I want a week</p>
          <Seg
            label="Most hours a week"
            value={a.maxHoursWeek}
            options={[...new Set([...MAX_CHOICES, a.maxHoursWeek])].map((h) => ({
              v: h,
              text: h == null ? "No limit" : `${h} h`,
            }))}
            onPick={(v) => setA((cur) => ({ ...cur, maxHoursWeek: v }))}
          />
        </div>
      </section>
      <div>
        <Button
          className="min-h-11"
          disabled={!!problem || saving.isPending}
          title={problem ?? undefined}
          onClick={() => saving.mutate()}
        >
          Save availability
        </Button>
        {problem && <p className="mt-1 text-xs text-[var(--hive-danger)]">{problem}</p>}
      </div>
    </div>
  );
}
