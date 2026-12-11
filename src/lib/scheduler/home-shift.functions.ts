// The home shift on the phone (B14): load the page, clock in, clock out, set a
// resident's day (Home / Absence day) and ask for a supervisor override.
// Clock-in runs the shared shift guard like every other clock-in (no rules of
// its own beyond "your shift, in the window, nothing else open") and writes a
// Home_Shift punch (evv_timesheets, no client, no GPS: RHS is not EVV) with
// the caller's login. Clock-out refuses while "Before you clock out" has
// anything open (home-notes.ts clockOutBlockers), checked here from the saved
// rows with the agency's current note minimum. An absence day is a
// client_absences row for that date, written with the service role after the
// caller is confirmed clocked in to this home's shift (staff have no
// medical-edit access). An override ask is an entry on the punch's history;
// the lead gives it from Needs you (punch-review.functions.ts).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { refusalLine, warningLines } from "@/lib/scheduler/rules";
import { checkShiftRows } from "@/lib/scheduler/shift-guard.server";
import {
  absenceFields,
  clockOutBlockers,
  clockOutRefusal,
  homeClockInProblem,
} from "@/lib/scheduler/home-notes";
import {
  hasCurrentOpenPunch,
  loadHomeShift,
  loadResidents,
  myEntries,
  myHomeShift,
  requireOpenHomePunch,
} from "@/lib/scheduler/home-shift.server";
import { loadNoteMinWords } from "@/lib/note-minimum";
import { notesOverrides, overrideAskedEntry } from "@/lib/scheduler/punch-history";
import { dayKey } from "@/lib/scheduler/time";

const uuid = z.string().uuid();
const ShiftInput = z.object({ organizationId: uuid, shiftId: uuid });

function caller(context: { supabase?: unknown; userId?: string | null }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { supabase, userId } = context as { supabase: any; userId: string | null };
  if (!supabase || !userId) throw new Error("Sign in again to continue.");
  return { db: supabase, userId };
}

const admin = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin;

export const getHomeShift = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.infer<typeof ShiftInput>) => ShiftInput.parse(d))
  .handler(async ({ data, context }) => {
    const { db, userId } = caller(context);
    return loadHomeShift(db, await admin(), data.organizationId, userId, data.shiftId);
  });

const ClockInInput = ShiftInput.extend({ reason: z.string().max(1000).nullable().optional() });

export const clockInHomeShift = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.infer<typeof ClockInInput>) => ClockInInput.parse(d))
  .handler(async ({ data, context }) => {
    const { db, userId } = caller(context);
    const now = new Date();
    const shift = await myHomeShift(db, data.organizationId, userId, data.shiftId);
    const problem = homeClockInProblem(
      shift,
      userId,
      now,
      await hasCurrentOpenPunch(db, userId, now),
    );
    if (problem) throw new Error(problem);
    const { verdict } = await checkShiftRows(db, data.organizationId, [shift], {
      reason: data.reason ?? null,
    });
    const refusal = refusalLine(verdict);
    if (refusal)
      return {
        ok: false as const,
        refusal,
        reasonLines: verdict.blocks.length ? [] : verdict.needReason.map((f) => f.message),
      };
    const at = now.toISOString();
    const { error } = await db.from("evv_timesheets").insert({
      organization_id: data.organizationId,
      staff_id: userId,
      client_id: null,
      scheduled_shift_id: shift.id,
      service_type_code: (shift.service_code ?? "RHS").toUpperCase(),
      shift_entry_type: "Home_Shift",
      clock_in_timestamp: at,
      raw_clock_in: at,
      gps_in_coordinates: {},
      gps_validated: false,
      status: "Active",
      override_reason: data.reason?.trim() || null,
    });
    if (error) throw new Error(error.message);
    return { ok: true as const, warnings: warningLines(verdict) };
  });

export const clockOutHomeShift = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.infer<typeof ShiftInput>) => ShiftInput.parse(d))
  .handler(async ({ data, context }) => {
    const { db, userId } = caller(context);
    const { shift, punch } = await requireOpenHomePunch(
      db,
      data.organizationId,
      userId,
      data.shiftId,
    );
    const [residents, entries, minWords] = await Promise.all([
      loadResidents(await admin(), data.organizationId, shift.team_id, dayKey(shift.starts_at)),
      myEntries(db, userId, shift.id),
      loadNoteMinWords(db, data.organizationId),
    ]);
    const home = residents.filter((r) => !r.absence);
    const refusal = clockOutRefusal(
      clockOutBlockers(home, entries, minWords, notesOverrides(punch.edit_audit_history_log)),
    );
    if (refusal) throw new Error(refusal);
    const at = new Date().toISOString();
    const { error } = await db
      .from("evv_timesheets")
      .update({
        clock_out_timestamp: at,
        raw_clock_out: at,
        gps_out_coordinates: {},
        status: "Pending",
      })
      .eq("id", punch.id)
      .is("clock_out_timestamp", null);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** A resident of this shift's home, on the shift's day, for a caller clocked in to it. */
async function residentOnShift(
  ctx: { db: unknown; userId: string },
  orgId: string,
  shiftId: string,
  clientId: string,
) {
  const { shift, punch } = await requireOpenHomePunch(ctx.db, orgId, ctx.userId, shiftId);
  const sb = await admin();
  const day = dayKey(shift.starts_at);
  const resident = (await loadResidents(sb, orgId, shift.team_id, day)).find(
    (r) => r.id === clientId,
  );
  if (!resident) throw new Error("That person doesn't live at this home.");
  return { shift, punch, resident, day, sb };
}

const DayInput = ShiftInput.extend({
  clientId: uuid,
  absent: z.boolean(),
  chip: z.string().max(40).optional(),
  detail: z.string().max(500).optional(),
});

/** Home / Absence day. Absence day saves the client's absence for the shift's day. */
export const setResidentDay = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.infer<typeof DayInput>) => DayInput.parse(d))
  .handler(async ({ data, context }) => {
    const ctx = caller(context);
    const { resident, day, sb } = await residentOnShift(
      ctx,
      data.organizationId,
      data.shiftId,
      data.clientId,
    );
    if (!data.absent) {
      if (!resident.absence) return { ok: true };
      if (!resident.absence.oneDay)
        throw new Error("This absence covers more than today. Ask your lead to change it.");
      const { error } = await sb
        .from("client_absences")
        .update({ archived_at: new Date().toISOString() })
        .eq("id", resident.absence.id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    if (resident.absence) return { ok: true };
    const f = absenceFields(data.chip ?? "", data.detail ?? "");
    if ("problem" in f) throw new Error(f.problem);
    const { error } = await sb.from("client_absences").insert({
      organization_id: data.organizationId,
      client_id: resident.id,
      from_date: day,
      to_date: day,
      reason: f.reason,
      notes: f.notes,
      created_by: ctx.userId,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const OverrideInput = ShiftInput.extend({ clientId: uuid });

/** "Ask for an override": lets the team member clock out; the lead decides in Needs you. */
export const askNotesOverride = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.infer<typeof OverrideInput>) => OverrideInput.parse(d))
  .handler(async ({ data, context }) => {
    const ctx = caller(context);
    const { punch, resident } = await residentOnShift(
      ctx,
      data.organizationId,
      data.shiftId,
      data.clientId,
    );
    const log = Array.isArray(punch.edit_audit_history_log) ? punch.edit_audit_history_log : [];
    if (notesOverrides(log).has(resident.id)) return { ok: true };
    const entry = overrideAskedEntry({
      by: ctx.userId,
      at: new Date().toISOString(),
      clientId: resident.id,
      clientName: resident.name,
    });
    const { error } = await ctx.db
      .from("evv_timesheets")
      .update({ edit_audit_history_log: [...log, entry] })
      .eq("id", punch.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
