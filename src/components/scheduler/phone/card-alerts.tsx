// Card alerts on My Schedule › Today (B12): "CPR expires Dec 19, 2026 · in 9
// days · Upload", for the signed-in team member only. Same 14-day rule as Needs
// you (needs-cards.ts) through myCardAlerts; Upload opens My evidence.
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { myCardAlerts } from "@/lib/scheduler/phone.functions";
import { cardAlertLine } from "@/lib/scheduler/phone";
import { dayKey } from "@/lib/scheduler/time";

export function CardAlerts({ organizationId }: { organizationId: string }) {
  const run = useServerFn(myCardAlerts);
  const q = useQuery({
    queryKey: ["my-card-alerts", organizationId],
    queryFn: () => run({ data: { organizationId } }),
    staleTime: 5 * 60_000,
  });
  if (!q.data?.length) return null;
  const today = dayKey(new Date());
  return (
    <section aria-label="Your cards" className="space-y-2">
      {q.data.map((c) => (
        <div
          key={c.key}
          className={`flex items-center gap-3 rounded-lg border p-3 ${c.expired ? "border-[var(--hive-danger)] bg-[var(--hive-danger-soft)]" : "border-[var(--hive-gold)] bg-[var(--hive-gold-soft)]"}`}
        >
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{cardAlertLine(c, today)}</p>
            <p className="text-xs text-[var(--hive-text-muted)]">
              Your upcoming shifts need it. Upload the new card and you're done.
            </p>
          </div>
          <Button asChild variant="outline" className="min-h-11">
            <Link to="/dashboard/my-evidence">Upload</Link>
          </Button>
        </div>
      ))}
    </section>
  );
}
