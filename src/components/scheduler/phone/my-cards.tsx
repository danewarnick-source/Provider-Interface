// Me › My cards (B13): each of the team member's own Evidence items with its
// expiry, worst first (my-cards.ts). Read from Evidence (evidence_items and
// evidence_files, the owner) with their own login. Upload opens My evidence.
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { myCards, type CardFile, type CardItem } from "@/lib/scheduler/my-cards";
import { dayKey } from "@/lib/scheduler/time";
import { Pill } from "@/components/scheduler/board/board-ui";
import { CARD } from "./use-my-requests";

export function MyCards({ orgId }: { orgId: string }) {
  const { user } = useAuth();
  const q = useQuery({
    enabled: !!user?.id,
    queryKey: ["my-cards", orgId, user?.id],
    queryFn: async () => {
      const { data: items, error } = await supabase
        .from("evidence_items")
        .select("id, title, evidence_type, expires_on, next_due_on, opted_out_at")
        .eq("organization_id", orgId)
        .eq("subject_type", "staff")
        .eq("subject_id", user!.id);
      if (error) throw error;
      const ids = (items ?? []).map((i) => i.id);
      const { data: files, error: fErr } = ids.length
        ? await supabase
            .from("evidence_files")
            .select("item_id, review_status, uploaded_at, attested_at")
            .in("item_id", ids)
        : { data: [], error: null };
      if (fErr) throw fErr;
      return myCards((items ?? []) as CardItem[], (files ?? []) as CardFile[], dayKey(new Date()));
    },
  });

  return (
    <section className={`${CARD} space-y-2`} aria-label="My cards">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">My cards</h2>
        <Link to="/dashboard/my-evidence" className="text-sm font-semibold underline">
          Open My evidence
        </Link>
      </div>
      {q.isLoading ? (
        <p className="text-sm text-[var(--hive-text-muted)]">Loading…</p>
      ) : q.error ? (
        <p className="text-sm text-[var(--hive-danger)]">
          Your cards didn't load. Reload to try again.
        </p>
      ) : !q.data?.length ? (
        <p className="text-sm text-[var(--hive-text-muted)]">
          No cards on file yet. Your agency adds what you need.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--hive-border)]">
          {q.data.map((c) => (
            <li key={c.id} className="flex items-center gap-2 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{c.title}</p>
                <p className="text-xs text-[var(--hive-text-muted)]">{c.line}</p>
              </div>
              {c.upload ? (
                <Button asChild variant="outline" className="min-h-11">
                  <Link to="/dashboard/my-evidence">Upload</Link>
                </Button>
              ) : (
                <Pill tone={c.tone}>{c.tone === "ok" ? "Current" : "Waiting"}</Pill>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
