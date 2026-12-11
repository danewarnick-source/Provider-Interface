// "Sent back to you" on the phone (B14, B16): the caller's entries the lead
// sent back from the daily note (daily_logs status 'rejected' with
// denial_reason): home-shift entries and host-home (HHS) daily notes alike.
// Fix entry edits it in place: the first text is kept in original_text, the
// new text is saved, the entry returns to pending_approval, and the lead who
// sent it back is told (no client names) with a link to that daily note.
// Writes with the caller's login (RLS: update own). Resident first names come
// from the service role, only for the caller's own entries (staff can't read
// clients, B13). No Nectar or AI.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { countNoteWords } from "@/lib/nectar-note-gate";
import { ENTRY_COLUMNS } from "@/lib/scheduler/home-shift.server";
import { notify } from "@/lib/scheduler/notify";

const uuid = z.string().uuid();

function caller(context: { supabase?: unknown; userId?: string | null }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { supabase, userId } = context as { supabase: any; userId: string | null };
  if (!supabase || !userId) throw new Error("Sign in again to fix your entry.");
  return { db: supabase, userId };
}

const admin = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin;

/** Entries the lead sent back to the caller (status rejected), with the resident's first name. */
export const mySentBackEntries = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { organizationId: string }) => z.object({ organizationId: uuid }).parse(d))
  .handler(async ({ data, context }) => {
    const ctx = caller(context);
    const { data: rows, error } = await ctx.db
      .from("daily_logs")
      .select(ENTRY_COLUMNS)
      .eq("organization_id", data.organizationId)
      .eq("user_id", ctx.userId)
      .eq("status", "rejected")
      .order("log_date");
    if (error) throw new Error(error.message);
    const list = (rows ?? []) as {
      id: string;
      client_id: string;
      log_date: string;
      narrative: string;
      denial_reason: string | null;
    }[];
    if (!list.length) return [];
    const { data: clients, error: cErr } = await (
      await admin()
    )
      .from("clients")
      .select("id, first_name")
      .eq("organization_id", data.organizationId)
      .in("id", [...new Set(list.map((r) => r.client_id))]);
    if (cErr) throw new Error(cErr.message);
    const first = new Map(
      (clients ?? []).map((c: { id: string; first_name: string | null }) => [
        c.id,
        c.first_name ?? "Resident",
      ]),
    );
    return list.map((r) => ({
      id: r.id,
      clientFirstName: first.get(r.client_id) ?? "Resident",
      logDate: r.log_date,
      narrative: r.narrative,
      denialReason: r.denial_reason,
    }));
  });

const FixInput = z.object({ organizationId: uuid, entryId: uuid, text: z.string().max(8000) });

/** Fix entry: new text goes back to the lead; the first text stays in original_text. */
export const fixSentBackEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.infer<typeof FixInput>) => FixInput.parse(d))
  .handler(async ({ data, context }) => {
    const ctx = caller(context);
    const text = data.text.trim();
    if (!text) throw new Error("Write the fixed entry first.");
    const { data: row, error } = await ctx.db
      .from("daily_logs")
      .select("id, client_id, log_date, narrative, original_text, denied_by, status")
      .eq("id", data.entryId)
      .eq("organization_id", data.organizationId)
      .eq("user_id", ctx.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row || row.status !== "rejected")
      throw new Error("That entry isn't waiting on you any more. Reload the page.");
    const { error: upErr } = await ctx.db
      .from("daily_logs")
      .update({
        narrative: text,
        word_count: countNoteWords(text),
        original_text: row.original_text ?? row.narrative,
        status: "pending_approval",
      })
      .eq("id", row.id)
      .eq("status", "rejected");
    if (upErr) throw new Error(upErr.message);
    if (row.denied_by)
      await notify(ctx.db, {
        organization_id: data.organizationId,
        type: "daily_log_exception",
        related_type: "home_note_fixed",
        related_id: row.id,
        recipient_user_id: row.denied_by,
        recipient_role: "manager",
        urgency: "normal",
        title: "A note you sent back was fixed",
        body: "The team member fixed the entry. The original is kept on record.",
        link_to: `/dashboard/daily-logs/${row.client_id}/${row.log_date}`,
      });
    return { ok: true };
  });
