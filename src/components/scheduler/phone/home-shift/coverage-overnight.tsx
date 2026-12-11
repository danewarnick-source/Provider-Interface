// Overnight on a host-away coverage shift (B16, Q3): while the host is away
// and agency staff cover the host home, the covering staff confirm each
// person stayed there that night (confirmOvernight, the same rule the host's
// daily note uses). Shown only on HHS home shifts (coverage shifts).
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { confirmOvernight } from "@/lib/scheduler/overnight.functions";
import { dayKey } from "@/lib/scheduler/time";
import type { HomeResident, HomeShiftView } from "@/lib/scheduler/home-shift.server";

export function CoverageOvernight({
  orgId,
  view,
  residents,
}: {
  orgId: string;
  view: HomeShiftView;
  residents: HomeResident[];
}) {
  const confirm = useServerFn(confirmOvernight);
  const [done, setDone] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  if (!residents.length) return null;

  async function stayed(clientId: string) {
    setBusy(clientId);
    try {
      await confirm({
        data: { organizationId: orgId, clientId, date: dayKey(view.shift.starts_at) },
      });
      setDone((d) => [...d, clientId]);
      toast.success("Overnight confirmed");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "That didn't save. Try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="space-y-2 rounded-xl border border-[var(--hive-border)] p-4">
      <h2 className="text-base font-semibold">Overnight</h2>
      <p className="text-sm text-[var(--hive-text-muted)]">
        The host is away. Confirm who stayed here tonight; a host-home day bills only with it.
      </p>
      {residents.map((r) => (
        <Button
          key={r.id}
          variant={done.includes(r.id) ? "default" : "outline"}
          className="min-h-11 w-full justify-start"
          disabled={busy === r.id || done.includes(r.id)}
          onClick={() => void stayed(r.id)}
        >
          {done.includes(r.id) ? "✓ " : ""}
          {r.name.split(" ")[0]} stayed here overnight
        </Button>
      ))}
    </section>
  );
}
