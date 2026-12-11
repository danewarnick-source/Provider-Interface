// The daily note's edits (B17), all Documentation edit at one of the
// caller's homes: Edit summary (RHS; the entries never change), Amend after
// approval (reason + new text, the approved text kept), and Send back to
// <staff> (the entry returns to its writer with the reason; the fix is
// home-notes-sent-back.functions.ts). Writes: note-review-write.server.ts.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { amendNote, saveSummary, sendBackEntry } from "@/lib/scheduler/note-review-write.server";
import { oneNote, reviewer, viewerName } from "@/lib/scheduler/note-review-viewer.server";

const uuid = z.string().uuid();
const Note = z.object({
  organizationId: uuid,
  clientId: uuid,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  code: z.enum(["RHS", "HHS"]),
});

const SummaryInput = Note.extend({ text: z.string().max(8000) });

export const saveNoteSummary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.infer<typeof SummaryInput>) => SummaryInput.parse(d))
  .handler(async ({ data, context }) => {
    const r = await reviewer(context, data.organizationId, "edit");
    const n = await oneNote(r, data.organizationId, data.clientId, data.date, data.code);
    await saveSummary(r.admin, data.organizationId, n, r.userId, data.text);
    return { ok: true };
  });

const AmendInput = Note.extend({ reason: z.string().max(500), text: z.string().max(8000) });

export const amendDailyNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.infer<typeof AmendInput>) => AmendInput.parse(d))
  .handler(async ({ data, context }) => {
    const r = await reviewer(context, data.organizationId, "edit");
    const n = await oneNote(r, data.organizationId, data.clientId, data.date, data.code);
    await amendNote(
      r.admin,
      n,
      { id: r.userId, name: await viewerName(r) },
      data.reason,
      data.text,
    );
    return { ok: true };
  });

const SendBackInput = Note.extend({ entryId: uuid, reason: z.string().max(500) });

export const sendBackNoteEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.infer<typeof SendBackInput>) => SendBackInput.parse(d))
  .handler(async ({ data, context }) => {
    const r = await reviewer(context, data.organizationId, "edit");
    const n = await oneNote(r, data.organizationId, data.clientId, data.date, data.code);
    await sendBackEntry(r.admin, data.organizationId, n, data.entryId, r.userId, data.reason);
    return { ok: true };
  });
