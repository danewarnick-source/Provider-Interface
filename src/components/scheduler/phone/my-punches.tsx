// Me › My punches (B13): the team member's own punches from the last 30 days
// with in / out / hours and Time's status (my-punches.ts). "Fix it" sends new
// times and a reason to the lead (fixMyPunch); it's off while a fix waits or
// after the lead fixed it. "I forgot to clock in" adds a missed punch that
// waits for the lead (missed-punch-form.tsx). A punch sent back shows the
// lead's note. Replaces the old My Time Corrections page.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { fmtDay } from "@/lib/scheduler/auth-outlook";
import {
  fixBlocked,
  MY_PUNCH_DAYS,
  myPunchHours,
  myPunchPill,
  myPunchTimes,
  type MyPunch,
} from "@/lib/scheduler/my-punches";
import { fixMyPunch } from "@/lib/scheduler/my-punches.functions";
import { myClientNames } from "@/lib/scheduler/phone-requests.functions";
import { fmtHours } from "@/lib/scheduler/time-punches";
import { addDaysKey, dayKey, parseLocalDate } from "@/lib/scheduler/time";
import { Pill } from "@/components/scheduler/board/board-ui";
import { MissedPunchForm } from "./missed-punch-form";
import { PunchTimesFields, type PunchTimes } from "./punch-times-fields";
import { CARD, errText } from "./use-my-requests";
import { useNow } from "./use-phone-reads";

const COLS =
  "id, client_id, service_type_code, scheduled_shift_id, clock_in_timestamp, clock_out_timestamp, corrected_clock_in, corrected_clock_out, review_status, review_note, is_edited_by_admin, shift_entry_type, override_reason, edit_reason";

function useMyPunches(orgId: string) {
  const { user } = useAuth();
  const clientNames = useServerFn(myClientNames);
  return useQuery({
    enabled: !!user?.id,
    queryKey: ["my-punches", orgId, user?.id],
    queryFn: async () => {
      const since = parseLocalDate(addDaysKey(dayKey(new Date()), -MY_PUNCH_DAYS)).toISOString();
      const { data, error } = await supabase
        .from("evv_timesheets")
        .select(COLS)
        .eq("organization_id", orgId)
        .eq("staff_id", user!.id)
        .gte("clock_in_timestamp", since)
        .order("clock_in_timestamp", { ascending: false });
      if (error) throw error;
      const punches = (data ?? []) as MyPunch[];
      const names = punches.length ? await clientNames({ data: { organizationId: orgId } }) : {};
      return punches.map((p) => ({
        ...p,
        client: p.client_id ? (names[p.client_id] ?? "") : "Home shift",
      }));
    },
  });
}

export function MyPunches({ orgId }: { orgId: string }) {
  const now = useNow();
  const qc = useQueryClient();
  const q = useMyPunches(orgId);
  const [fixing, setFixing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const send = useServerFn(fixMyPunch);
  const fix = useMutation({
    mutationFn: ({ id, ...t }: { id: string } & PunchTimes) =>
      send({ data: { organization_id: orgId, timesheet_id: id, ...t } }),
    onSuccess: () => {
      toast.success("Sent to your lead");
      setFixing(null);
      void qc.invalidateQueries({ queryKey: ["my-punches"] });
    },
    onError: (e) => toast.error(errText(e)),
  });
  const punches = q.data ?? [];

  return (
    <section className={`${CARD} space-y-2`} aria-label="My punches">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">My punches</h2>
        {!adding && (
          <Button variant="outline" className="min-h-11" onClick={() => setAdding(true)}>
            I forgot to clock in
          </Button>
        )}
      </div>
      <p className="text-xs text-[var(--hive-text-muted)]">Last {MY_PUNCH_DAYS} days.</p>
      {adding && (
        <MissedPunchForm
          orgId={orgId}
          punchedShifts={punches.map((p) => p.scheduled_shift_id).filter((x): x is string => !!x)}
          onDone={() => setAdding(false)}
        />
      )}
      {q.isLoading ? (
        <p className="text-sm text-[var(--hive-text-muted)]">Loading…</p>
      ) : q.error ? (
        <p className="text-sm text-[var(--hive-danger)]">
          Your punches didn't load. Reload to try again.
        </p>
      ) : !punches.length ? (
        <p className="text-sm text-[var(--hive-text-muted)]">
          No punches in the last {MY_PUNCH_DAYS} days.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--hive-border)]">
          {punches.map((p) => {
            const pill = myPunchPill(p, now);
            const blocked = fixBlocked(p, now);
            return (
              <li key={p.id} className="space-y-2 py-2">
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">
                      {fmtDay(dayKey(p.clock_in_timestamp))} ·{" "}
                      {[p.client, p.service_type_code.toUpperCase()].filter(Boolean).join(" ")}
                    </p>
                    <p className="text-xs text-[var(--hive-text-muted)]">
                      {myPunchTimes(p)} · {fmtHours(myPunchHours(p))}
                    </p>
                    {p.review_status === "rejected" && p.review_note && (
                      <p className="text-xs">Your lead asked: “{p.review_note}”</p>
                    )}
                  </div>
                  <Pill tone={pill.tone}>{pill.label}</Pill>
                </div>
                {fixing === p.id ? (
                  <PunchTimesFields
                    id={`fix-${p.id}`}
                    startIn={p.corrected_clock_in ?? p.clock_in_timestamp}
                    startOut={p.corrected_clock_out ?? p.clock_out_timestamp}
                    busy={fix.isPending}
                    sendLabel="Send fix to your lead"
                    placeholder="e.g. Forgot to clock out; left at 4:00p"
                    onSend={(t) => fix.mutate({ id: p.id, ...t })}
                    onCancel={() => setFixing(null)}
                  />
                ) : (
                  <div>
                    <Button
                      variant="outline"
                      className="min-h-11"
                      disabled={!!blocked}
                      title={blocked ?? undefined}
                      onClick={() => setFixing(p.id)}
                    >
                      Fix it
                    </Button>
                    {blocked && (
                      <span className="ml-2 text-xs text-[var(--hive-text-muted)]">{blocked}</span>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
