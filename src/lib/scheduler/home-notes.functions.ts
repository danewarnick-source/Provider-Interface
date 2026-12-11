// Home-shift note writes (B14). Each entry is a daily_logs row for one
// resident (entry_kind goal | other | group | not_supported), linked to the
// shift, written with the caller's login (RLS: insert and update their own).
// The page autosaves one row per (shift, resident, kind, goal); a picked goal
// starts as an empty goal row and unpicking removes it (service role, only
// the caller's own row on this shift: staff can't delete daily_logs). A row's
// log_date is the Denver day it was first saved, so entries after midnight
// file to the next day. A group activity is one row per tagged resident with
// the same group_id (Dane, Dec 10). Every write needs the caller clocked in
// to the shift (requireOpenHomePunch); an approved entry is never changed
// (Review notes, B17). Sent back → Fix entry is
// home-notes-sent-back.functions.ts. No Nectar or AI.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { countNoteWords } from "@/lib/nectar-note-gate";
import { loadNoteMinWords } from "@/lib/note-minimum";
import { groupProblem, logDateFor, NOT_SUPPORTED_REASONS } from "@/lib/scheduler/home-notes";
import { loadResidents, requireOpenHomePunch } from "@/lib/scheduler/home-shift.server";
import { dayKey } from "@/lib/scheduler/time";

const uuid = z.string().uuid();
const Text = z.string().max(8000);

function caller(context: { supabase?: unknown; userId?: string | null }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { supabase, userId } = context as { supabase: any; userId: string | null };
  if (!supabase || !userId) throw new Error("Sign in again to save your notes.");
  return { db: supabase, userId };
}

const admin = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin;

/** The caller is clocked in to the shift, and these people live at its home. */
async function onShift(
  ctx: ReturnType<typeof caller>,
  orgId: string,
  shiftId: string,
  clientIds: string[],
) {
  const { shift } = await requireOpenHomePunch(ctx.db, orgId, ctx.userId, shiftId);
  const residents = await loadResidents(
    await admin(),
    orgId,
    shift.team_id,
    dayKey(shift.starts_at),
  );
  for (const id of clientIds) {
    const r = residents.find((x) => x.id === id);
    if (!r) throw new Error("That person doesn't live at this home.");
    if (r.absence)
      throw new Error(`${r.name} is on an absence day. Mark them Home to write about them.`);
  }
  return { shift, residents };
}

function newRow(
  ctx: ReturnType<typeof caller>,
  orgId: string,
  shiftId: string,
  clientId: string,
  kind: string,
  text: string,
  extra: { goal_id?: string | null; group_id?: string | null } = {},
) {
  return {
    organization_id: orgId,
    user_id: ctx.userId,
    client_id: clientId,
    scheduled_shift_id: shiftId,
    entry_kind: kind,
    goal_id: extra.goal_id ?? null,
    group_id: extra.group_id ?? null,
    narrative: text,
    word_count: countNoteWords(text),
    log_date: logDateFor(new Date()),
    status: "pending_approval",
  };
}

/** The caller's existing row for (shift, resident, kind, goal). */
async function findRow(
  ctx: ReturnType<typeof caller>,
  shiftId: string,
  clientId: string,
  kind: string,
  goalId: string | null,
) {
  let q = ctx.db
    .from("daily_logs")
    .select("id")
    .eq("user_id", ctx.userId)
    .eq("scheduled_shift_id", shiftId)
    .eq("client_id", clientId)
    .eq("entry_kind", kind);
  q = goalId ? q.eq("goal_id", goalId) : q.is("goal_id", null);
  const { data, error } = await q.limit(1);
  if (error) throw new Error(error.message);
  return (data?.[0]?.id as string | undefined) ?? null;
}

const EntryInput = z.object({
  organizationId: uuid,
  shiftId: uuid,
  clientId: uuid,
  kind: z.enum(["goal", "other"]),
  goalId: uuid.nullable().optional(),
  text: Text,
});

/** Autosave a goal box (picking a goal saves it empty) or Other support. Empty Other is removed. */
export const saveHomeEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.infer<typeof EntryInput>) => EntryInput.parse(d))
  .handler(async ({ data, context }) => {
    const ctx = caller(context);
    const goalId = data.kind === "goal" ? (data.goalId ?? null) : null;
    if (data.kind === "goal" && !goalId) throw new Error("Pick the goal this box is for.");
    const { residents } = await onShift(ctx, data.organizationId, data.shiftId, [data.clientId]);
    if (
      goalId &&
      !residents.find((r) => r.id === data.clientId)?.goals.some((g) => g.id === goalId)
    )
      throw new Error("That goal isn't on their plan any more. Reload the page.");
    const id = await findRow(ctx, data.shiftId, data.clientId, data.kind, goalId);
    if (!id && data.kind === "other" && !data.text.trim()) return { id: null };
    if (id && data.kind === "other" && !data.text.trim()) {
      await removeOwn(ctx, id, data.shiftId);
      return { id: null };
    }
    if (id) {
      const { error } = await ctx.db
        .from("daily_logs")
        .update({ narrative: data.text, word_count: countNoteWords(data.text) })
        .eq("id", id)
        .eq("user_id", ctx.userId)
        .neq("status", "approved");
      if (error) throw new Error(error.message);
      return { id };
    }
    const { data: row, error } = await ctx.db
      .from("daily_logs")
      .insert(
        newRow(ctx, data.organizationId, data.shiftId, data.clientId, data.kind, data.text, {
          goal_id: goalId,
        }),
      )
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: row.id as string };
  });

async function removeOwn(ctx: ReturnType<typeof caller>, id: string, shiftId: string) {
  const { error } = await (
    await admin()
  )
    .from("daily_logs")
    .delete()
    .eq("id", id)
    .eq("user_id", ctx.userId)
    .eq("scheduled_shift_id", shiftId)
    .eq("status", "pending_approval");
  if (error) throw new Error(error.message);
}

const UnpickInput = z.object({ organizationId: uuid, shiftId: uuid, clientId: uuid, goalId: uuid });

/** Unpick a goal: its box goes away (only the caller's own row on this open shift). */
export const unpickGoal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.infer<typeof UnpickInput>) => UnpickInput.parse(d))
  .handler(async ({ data, context }) => {
    const ctx = caller(context);
    await requireOpenHomePunch(ctx.db, data.organizationId, ctx.userId, data.shiftId);
    const id = await findRow(ctx, data.shiftId, data.clientId, "goal", data.goalId);
    if (id) await removeOwn(ctx, id, data.shiftId);
    return { ok: true };
  });

const GroupInput = z.object({
  organizationId: uuid,
  shiftId: uuid,
  clientIds: z.array(uuid).max(30),
  text: Text,
});

/** One group activity: the same entry on each tagged resident, linked by group_id. */
export const saveGroupActivity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.infer<typeof GroupInput>) => GroupInput.parse(d))
  .handler(async ({ data, context }) => {
    const ctx = caller(context);
    const ids = [...new Set(data.clientIds)];
    const problem = groupProblem(
      data.text,
      ids,
      await loadNoteMinWords(ctx.db, data.organizationId),
    );
    if (problem) throw new Error(problem);
    await onShift(ctx, data.organizationId, data.shiftId, ids);
    const group_id = crypto.randomUUID();
    const text = data.text.trim();
    const { error } = await ctx.db
      .from("daily_logs")
      .insert(
        ids.map((id) =>
          newRow(ctx, data.organizationId, data.shiftId, id, "group", text, { group_id }),
        ),
      );
    if (error) throw new Error(error.message);
    return { ok: true, count: ids.length };
  });

const SkipInput = z.object({
  organizationId: uuid,
  shiftId: uuid,
  clientId: uuid,
  reason: z.enum(NOT_SUPPORTED_REASONS),
});

/** "I didn't support <name>": one not_supported entry with the reason as its text. */
export const markNotSupported = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.infer<typeof SkipInput>) => SkipInput.parse(d))
  .handler(async ({ data, context }) => {
    const ctx = caller(context);
    await onShift(ctx, data.organizationId, data.shiftId, [data.clientId]);
    const id = await findRow(ctx, data.shiftId, data.clientId, "not_supported", null);
    const { error } = id
      ? await ctx.db
          .from("daily_logs")
          .update({ narrative: data.reason })
          .eq("id", id)
          .neq("status", "approved")
      : await ctx.db
          .from("daily_logs")
          .insert(
            newRow(
              ctx,
              data.organizationId,
              data.shiftId,
              data.clientId,
              "not_supported",
              data.reason,
            ),
          );
    if (error) throw new Error(error.message);
    return { ok: true };
  });
