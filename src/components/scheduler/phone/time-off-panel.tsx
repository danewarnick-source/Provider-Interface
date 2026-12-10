// Requests › Time off (B13): first and last day, type and note. Before it's
// sent it lists the shifts they'd miss (previewTimeOff), then Send saves it
// (createTimeOffRequest, requests.ts) and the lead sees it in Needs you. Their
// requests follow with status; a waiting one can be cancelled.
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { fmtDay } from "@/lib/scheduler/auth-outlook";
import {
  affectedSummary,
  TIME_OFF_LABEL,
  TIME_OFF_TYPES,
  timeOffPill,
  timeOffProblem,
  timeOffSentText,
  type TimeOffType,
} from "@/lib/scheduler/phone-requests";
import { previewTimeOff } from "@/lib/scheduler/phone-requests.functions";
import { cancelTimeOffRequest, createTimeOffRequest } from "@/lib/scheduler/requests";
import { dayKey } from "@/lib/scheduler/time";
import { Pill } from "@/components/scheduler/board/board-ui";
import { CARD, errText, useMyRequests, useRequestsRefresh } from "./use-my-requests";

const range = (a: string, b: string) => (a === b ? fmtDay(a) : `${fmtDay(a)} – ${fmtDay(b)}`);

export function TimeOffPanel({ orgId }: { orgId: string }) {
  const { user } = useAuth();
  const today = dayKey(new Date());
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [type, setType] = useState<TimeOffType>("pto");
  const [note, setNote] = useState("");
  const problem = timeOffProblem(from, to || from, today);
  const preview = useServerFn(previewTimeOff);
  const affected = useQuery({
    enabled: !problem,
    queryKey: ["time-off-preview", orgId, from, to || from],
    queryFn: () => preview({ data: { organizationId: orgId, from, to: to || from } }),
  });
  const list = useMyRequests(orgId);
  const refresh = useRequestsRefresh();
  const send = useMutation({
    mutationFn: () =>
      createTimeOffRequest({
        organization_id: orgId,
        staff_id: user!.id,
        start_date: from,
        end_date: to || from,
        type,
        note,
      }),
    onSuccess: () => {
      toast.success(timeOffSentText(affected.data?.length ?? 0));
      setFrom("");
      setTo("");
      setNote("");
      refresh();
    },
    onError: (e) => toast.error(errText(e)),
  });
  const cancel = useMutation({
    mutationFn: (id: string) => cancelTimeOffRequest(id, user!.id),
    onSuccess: () => {
      toast.success("Cancelled");
      refresh();
    },
    onError: (e) => toast.error(errText(e)),
  });

  return (
    <div className="space-y-4">
      <section className={`${CARD} space-y-3`} aria-label="Ask for time off">
        <h2 className="text-base font-semibold">Ask for time off</h2>
        <div className="grid grid-cols-2 gap-2">
          <div className="grid gap-1">
            <Label htmlFor="off-from">First day</Label>
            <Input
              id="off-from"
              type="date"
              min={today}
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="min-h-11"
            />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="off-to">Last day</Label>
            <Input
              id="off-to"
              type="date"
              min={from || today}
              value={to}
              placeholder="Same day"
              onChange={(e) => setTo(e.target.value)}
              className="min-h-11"
            />
          </div>
        </div>
        <div role="radiogroup" aria-label="Type" className="flex flex-wrap gap-2">
          {TIME_OFF_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={type === t}
              onClick={() => setType(t)}
              className={`min-h-11 rounded-full border px-3 text-sm font-semibold ${type === t ? "border-[var(--hive-text)] bg-[var(--hive-text)] text-[var(--hive-surface)]" : "border-[var(--hive-border)]"}`}
            >
              {TIME_OFF_LABEL[t]}
            </button>
          ))}
        </div>
        <Input
          aria-label="Note (optional)"
          placeholder="Note (optional)"
          value={note}
          maxLength={500}
          onChange={(e) => setNote(e.target.value)}
          className="min-h-11"
        />
        {!problem && (
          <p className="text-sm" aria-live="polite">
            {affected.isLoading
              ? "Checking your shifts…"
              : affected.data
                ? `${affectedSummary(affected.data)}${affected.data.length ? " If it's approved, your lead finds someone." : ""}`
                : "Your shifts didn't load. You can still send it."}
          </p>
        )}
        <div>
          <Button
            className="min-h-11"
            disabled={!!problem || send.isPending}
            title={problem ?? undefined}
            onClick={() => send.mutate()}
          >
            Send request
          </Button>
          {problem && from && <p className="mt-1 text-xs text-[var(--hive-danger)]">{problem}</p>}
          {!from && (
            <p className="mt-1 text-xs text-[var(--hive-text-muted)]">Pick the days first.</p>
          )}
        </div>
      </section>

      <section className="space-y-2" aria-label="Your time-off requests">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--hive-text-muted)]">
          Your requests
        </h3>
        {list.data?.timeOff.length ? (
          list.data.timeOff.map((r) => {
            const pill = timeOffPill(r.status);
            return (
              <div key={r.id} className={`${CARD} flex items-center gap-3`}>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{range(r.start_date, r.end_date)}</p>
                  <p className="truncate text-xs text-[var(--hive-text-muted)]">
                    {TIME_OFF_LABEL[r.type as keyof typeof TIME_OFF_LABEL] ?? r.type}
                    {r.note ? ` · ${r.note}` : ""}
                  </p>
                </div>
                <Pill tone={pill.tone}>{pill.label}</Pill>
                {r.status === "pending" && (
                  <Button
                    variant="outline"
                    className="min-h-11"
                    disabled={cancel.isPending}
                    onClick={() => cancel.mutate(r.id)}
                  >
                    Cancel request
                  </Button>
                )}
              </div>
            );
          })
        ) : (
          <p className="text-sm text-[var(--hive-text-muted)]">
            {list.isLoading ? "Loading…" : "None yet."}
          </p>
        )}
      </section>
    </div>
  );
}
