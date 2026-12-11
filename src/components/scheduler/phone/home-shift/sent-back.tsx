// "Sent back to you" on My Schedule › Today (B14, B16): entries the lead sent
// back from the daily note (home-shift entries and host-home daily notes),
// with their reason. Fix entry opens the text; Send to your
// lead saves it and returns it for review, keeping the original on record
// (home-notes-sent-back.functions.ts). Hidden when nothing is waiting.
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatDate } from "@/lib/clients/dates";
import { countNoteWords } from "@/lib/nectar-note-gate";
import {
  fixSentBackEntry,
  mySentBackEntries,
} from "@/lib/scheduler/home-notes-sent-back.functions";

export function SentBack({ orgId }: { orgId: string }) {
  const load = useServerFn(mySentBackEntries);
  const fix = useServerFn(fixSentBackEntry);
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["sent-back-notes", orgId],
    queryFn: () => load({ data: { organizationId: orgId } }),
  });
  const [open, setOpen] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const list = q.data ?? [];
  if (!list.length) return null;

  async function send(id: string) {
    setBusy(true);
    try {
      await fix({ data: { organizationId: orgId, entryId: id, text } });
      toast.success("Sent back to your lead · original kept");
      setOpen(null);
      await qc.invalidateQueries({ queryKey: ["sent-back-notes", orgId] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "That didn't send. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 rounded-xl border border-[var(--hive-gold)] bg-[var(--hive-surface)] p-4">
      <div>
        <h2 className="text-base font-semibold">Sent back to you ({list.length})</h2>
        <p className="text-sm text-[var(--hive-text-muted)]">
          Fix these and they go back to your lead. Your original stays on record.
        </p>
      </div>
      {list.map((e) => (
        <div key={e.id} className="space-y-2 rounded-lg border border-[var(--hive-border)] p-3">
          <p className="text-xs text-[var(--hive-text-muted)]">
            {formatDate(e.logDate)} · {e.clientFirstName}
          </p>
          {open === e.id ? (
            <>
              <label htmlFor={`fix-${e.id}`} className="text-sm font-semibold">
                Your entry
              </label>
              <Textarea
                id={`fix-${e.id}`}
                rows={5}
                value={text}
                onChange={(x) => setText(x.target.value)}
              />
              <p className="text-xs text-[var(--hive-text-muted)]">{countNoteWords(text)} words</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  className="min-h-11"
                  disabled={busy || !text.trim() || text.trim() === e.narrative.trim()}
                  title={text.trim() === e.narrative.trim() ? "Change the entry first." : undefined}
                  onClick={() => void send(e.id)}
                >
                  Send to your lead
                </Button>
                <Button variant="outline" className="min-h-11" onClick={() => setOpen(null)}>
                  Cancel
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm">“{e.narrative}”</p>
              {e.denialReason && (
                <p className="text-xs font-semibold text-[var(--hive-gold)]">
                  Your lead: {e.denialReason}
                </p>
              )}
              <Button
                className="min-h-11"
                onClick={() => {
                  setOpen(e.id);
                  setText(e.narrative);
                }}
              >
                Fix entry
              </Button>
            </>
          )}
        </div>
      ))}
    </section>
  );
}
