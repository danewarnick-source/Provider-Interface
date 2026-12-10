// "Host away…" (B7b, demo dlgHostAway): the days a host home's host is away
// and an optional why. Saving records an approved time off for the host
// (saveHostAway) and puts a Host away row in Needs you until coverage is set.
// Periods already recorded from today on are listed; Change dates loads one
// into the form (the Needs you row then offers coverage for new days and
// Cancel these for coverage outside the new dates). A home with no host says
// "Set the host first" with a link to the home's settings. Opened from the
// board's Clients view (board-drawers.tsx) and Settings › Homes (home-page.tsx);
// both show it only with scheduling edit.
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DrawerShell } from "@/components/scheduler/board/board-ui";
import { fmtDay } from "@/lib/scheduler/auth-outlook";
import { loadHostAway, saveHostAway } from "@/lib/scheduler/host-away.functions";
import { dayKey } from "@/lib/scheduler/time";

type Form = { id?: string; start: string; end: string; note: string };
const EMPTY: Form = { start: "", end: "", note: "" };
const range = (a: string, b: string) => (a === b ? fmtDay(a) : `${fmtDay(a)} – ${fmtDay(b)}`);
const names = (list: string[]) =>
  list.length < 2 ? (list[0] ?? "") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`;

function problemOf(f: Form, today: string): string | null {
  if (!f.start || !f.end) return "Pick the first and last day away.";
  if (f.end < f.start) return "The last day away is before the first.";
  if (!f.id && f.end < today) return "Those days are already over.";
  return null;
}

export function HostAwayDialog({
  orgId,
  teamId,
  onClose,
}: {
  orgId: string;
  teamId: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const load = useServerFn(loadHostAway);
  const save = useServerFn(saveHostAway);
  const today = dayKey(new Date());
  const q = useQuery({
    queryKey: ["host-away", orgId, teamId],
    queryFn: () => load({ data: { organization_id: orgId, team_id: teamId } }),
  });
  const [form, setForm] = useState<Form>(EMPTY);
  const problem = problemOf(form, today);
  const m = useMutation({
    mutationFn: () =>
      save({
        data: {
          organization_id: orgId,
          team_id: teamId,
          id: form.id,
          start_date: form.start,
          end_date: form.end,
          note: form.note,
        },
      }),
    onSuccess: () => {
      toast.success(
        form.id ? "Host away dates saved" : "Saved. It's in Needs you until coverage is set.",
      );
      for (const key of ["needs-you", "scheduler-board", "host-away"])
        void qc.invalidateQueries({ queryKey: [key] });
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const d = q.data;
  const dirty = !!(form.start || form.end || form.note.trim());

  return (
    <DrawerShell
      open
      onClose={onClose}
      kicker={d?.homeName ?? "Host home"}
      title="Host away"
      dirty={dirty}
      unsaved="these days"
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          {d?.host && (
            <Button
              className="min-h-11"
              disabled={!!problem || m.isPending}
              title={problem ?? undefined}
              onClick={() => m.mutate()}
            >
              {m.isPending ? "Saving…" : form.id ? "Save dates" : "Save"}
            </Button>
          )}
        </>
      }
    >
      {q.isLoading ? (
        <p className="text-sm text-[var(--hive-text-muted)]">Loading the home…</p>
      ) : q.error || !d ? (
        <p className="text-sm text-[var(--hive-danger)]">
          This home didn't load: {(q.error as Error | null)?.message ?? "not found"}. Close and try
          again.
        </p>
      ) : !d.host ? (
        <div className="space-y-2 text-sm">
          <p>
            <b>Set the host first.</b> {d.homeName} has no host yet, so there's no one to record as
            away.
          </p>
          <Button asChild variant="outline" className="min-h-11">
            <Link to="/dashboard/settings/homes/$teamId" params={{ teamId }}>
              Set the host in Settings › Homes
            </Link>
          </Button>
        </div>
      ) : (
        <>
          <p className="text-sm">
            {d.host.name} host{d.residents.length ? "s" : ""} {names(d.residents) || "no one yet"}.
            While they're away, someone has to be with{" "}
            {d.residents.length > 1 ? "them" : (d.residents[0]?.split(" ")[0] ?? "the residents")}.
          </p>
          {d.periods.length > 0 && (
            <ul className="space-y-1 rounded-lg border border-[var(--hive-border)] p-2 text-sm">
              {d.periods.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2">
                  <span>
                    <b>{range(p.start_date, p.end_date)}</b>
                    {p.note ? ` · ${p.note}` : ""}
                  </span>
                  <Button
                    variant="outline"
                    className="min-h-11"
                    aria-label={`Change dates for ${range(p.start_date, p.end_date)}`}
                    onClick={() =>
                      setForm({
                        id: p.id,
                        start: p.start_date,
                        end: p.end_date,
                        note: p.note ?? "",
                      })
                    }
                  >
                    Change dates
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="ha-start">First day away</Label>
              <Input
                id="ha-start"
                type="date"
                autoFocus
                value={form.start}
                onChange={(e) => setForm({ ...form, start: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ha-end">Last day away</Label>
              <Input
                id="ha-end"
                type="date"
                min={form.start || undefined}
                value={form.end}
                onChange={(e) => setForm({ ...form, end: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="ha-note">Why (optional)</Label>
            <Input
              id="ha-note"
              placeholder="e.g. Surgery, vacation"
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
            />
          </div>
          {problem && dirty ? <p className="text-xs text-[var(--hive-danger)]">{problem}</p> : null}
          <p className="text-xs text-[var(--hive-text-muted)]">
            {form.id
              ? "Changing the dates updates the Needs you row. Coverage shifts outside the new dates are listed there to cancel."
              : "Saving adds a Needs you item. From there you add coverage shifts or note that they stay somewhere else."}
          </p>
        </>
      )}
    </DrawerShell>
  );
}
