// The admin's two time writes (B9, Dane Dec 10: "corrections, never
// overwrite"). Both need Timesheets edit and write through the caller's own
// login (RLS: is_org_admin_or_manager may update and insert evv_timesheets).
//
// fixPunch: "Fix this punch" (Scheduler › Time's History drawer and
// Documentation › Records). Saves an approved correction in
// corrected_clock_in/out with the required reason and the admin's name, marks
// it Manual and appends to edit_audit_history_log. The original punch
// (clock_*, raw_*, rounded_*) is never written; billing already prefers an
// approved correction (effectiveBillingTimes).
//
// addPunch: "Add a punch" (Time, Needs you's Missed visit row, and Records'
// "Add timesheet manually"). Inserts a Manual_Entry punch for a person, on a
// shift when there is one (the shift then has a punch, so its Missed visit
// row clears). The shift, or the client and code when there's none, runs the
// shared rules (shift-guard.server.ts) like a clock-in; the reason typed
// answers any "needs a reason" rule.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireCategory } from "@/lib/access/require";
import { padMemberId } from "@/lib/evv-codes";
import { checkShiftRows, SHIFT_COLUMNS, type ShiftRowIn } from "@/lib/scheduler/shift-guard.server";
import { loadStaffNames } from "@/lib/scheduler/staff-lookup";
import { addedEntry, correctionEntry, ruleNotes } from "@/lib/scheduler/punch-history";
import { punchProblem } from "@/lib/scheduler/time-punches";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

const iso = z.string().datetime({ offset: true });

const FixInput = z.object({
  organization_id: z.string().uuid(),
  timesheet_id: z.string().uuid(),
  clock_in: iso,
  clock_out: iso,
  reason: z.string().max(1000),
});

const AddInput = z.object({
  organization_id: z.string().uuid(),
  staff_id: z.string().uuid(),
  shift_id: z.string().uuid().nullable().optional(),
  client_id: z.string().uuid().nullable().optional(),
  service_code: z.string().max(16).nullable().optional(),
  clock_in: iso,
  clock_out: iso,
  reason: z.string().max(1000),
});

async function adminName(db: Db, userId: string): Promise<string> {
  const [me] = await loadStaffNames(db, [userId]);
  return me?.name && me.name !== "Staff" ? me.name : "Administrator";
}

function check(inIso: string, outIso: string, reason: string) {
  const problem = punchProblem(inIso, outIso, reason);
  if (problem) throw new Error(problem);
}

export const fixPunch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.input<typeof FixInput>) => FixInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!supabase || !userId) throw new Error("Sign in again to fix a punch.");
    await requireCategory(supabase, userId, data.organization_id, "timesheets", "edit");
    check(data.clock_in, data.clock_out, data.reason);
    const { data: row, error } = await supabase
      .from("evv_timesheets")
      .select("id, clock_in_timestamp, clock_out_timestamp, edit_audit_history_log")
      .eq("id", data.timesheet_id)
      .eq("organization_id", data.organization_id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("That punch isn't there any more, or you can't see it. Reload.");
    const now = new Date().toISOString();
    const name = await adminName(supabase, userId);
    const reason = data.reason.trim();
    const prior = Array.isArray(row.edit_audit_history_log) ? row.edit_audit_history_log : [];
    const { data: saved, error: upErr } = await supabase
      .from("evv_timesheets")
      .update({
        corrected_clock_in: data.clock_in,
        corrected_clock_out: data.clock_out,
        edit_reason: reason,
        edited_by: userId,
        edited_at: now,
        edited_by_admin_name: name,
        is_edited_by_admin: true,
        review_status: "approved",
        reviewed_by: userId,
        reviewed_at: now,
        edit_audit_history_log: [
          ...prior,
          correctionEntry({
            by: userId,
            byName: name,
            at: now,
            from: { in: row.clock_in_timestamp, out: row.clock_out_timestamp },
            to: { in: data.clock_in, out: data.clock_out },
            reason,
          }),
        ],
      })
      .eq("id", row.id)
      .eq("organization_id", data.organization_id)
      .select("id");
    if (upErr) throw new Error(upErr.message);
    if (!saved?.length) throw new Error("You can't edit this punch. Ask an Owner or Admin.");
    return { ok: true };
  });

async function loadShift(db: Db, orgId: string, id: string): Promise<ShiftRowIn> {
  const { data, error } = await db
    .from("scheduled_shifts")
    .select(SHIFT_COLUMNS)
    .eq("organization_id", orgId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("That shift isn't there any more. Reload.");
  return data as ShiftRowIn;
}

export const addPunch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.input<typeof AddInput>) => AddInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!supabase || !userId) throw new Error("Sign in again to add a punch.");
    const org = data.organization_id;
    await requireCategory(supabase, userId, org, "timesheets", "edit");
    check(data.clock_in, data.clock_out, data.reason);
    const reason = data.reason.trim();

    const shift = data.shift_id ? await loadShift(supabase, org, data.shift_id) : null;
    if (shift && shift.staff_id !== data.staff_id)
      throw new Error("That shift is someone else's. Pick their shift, or no shift.");
    const clientId = shift?.client_id ?? data.client_id ?? null;
    const code = (shift?.service_code ?? data.service_code ?? "").trim().toUpperCase();
    if (!clientId) throw new Error("Pick the client this time was for.");
    if (!code) throw new Error("Pick the service code.");
    if (shift?.id) {
      const { data: has, error } = await supabase
        .from("evv_timesheets")
        .select("id")
        .eq("organization_id", org)
        .eq("scheduled_shift_id", shift.id)
        .limit(1);
      if (error) throw new Error(error.message);
      if (has?.length) throw new Error("This shift already has a punch. Fix that one in Time.");
    }
    // Time already worked is a fact: the rules still run, but with the
    // required reason nothing blocks it (Dane, Dec 10). Every finding is kept
    // in the punch's history and shown back to the admin.
    const { findings } = await checkShiftRows(
      supabase,
      org,
      [
        shift
          ? { ...shift, client_id: clientId }
          : {
              staff_id: data.staff_id,
              client_id: clientId,
              service_code: code,
              starts_at: data.clock_in,
              ends_at: data.clock_out,
            },
      ],
      { reason },
    );
    const warnings = ruleNotes(findings);

    const [{ data: orgRow }, { data: client }] = await Promise.all([
      supabase.from("organizations").select("dhhs_provider_id").eq("id", org).maybeSingle(),
      supabase
        .from("clients")
        .select("medicaid_id")
        .eq("id", clientId)
        .eq("organization_id", org)
        .maybeSingle(),
    ]);
    const now = new Date().toISOString();
    const name = await adminName(supabase, userId);
    const { data: row, error } = await supabase
      .from("evv_timesheets")
      .insert({
        organization_id: org,
        staff_id: data.staff_id,
        client_id: clientId,
        service_type_code: code,
        scheduled_shift_id: shift?.id ?? null,
        clock_in_timestamp: data.clock_in,
        clock_out_timestamp: data.clock_out,
        raw_clock_in: data.clock_in,
        raw_clock_out: data.clock_out,
        rounded_clock_in: data.clock_in,
        rounded_clock_out: data.clock_out,
        gps_in_coordinates: {},
        gps_out_coordinates: {},
        gps_validated: false,
        is_out_of_bounds: false,
        utah_medicaid_provider_id:
          (orgRow as { dhhs_provider_id: string | null } | null)?.dhhs_provider_id ?? "MANUAL",
        utah_medicaid_member_id: padMemberId(
          (client as { medicaid_id: string | null } | null)?.medicaid_id ?? "",
        ),
        shift_entry_type: "Manual_Entry",
        status: "Approved",
        review_status: "approved",
        reviewed_by: userId,
        reviewed_at: now,
        is_edited_by_admin: true,
        edited_by: userId,
        edited_by_admin_name: name,
        edited_at: now,
        edit_reason: reason,
        edit_audit_history_log: [
          addedEntry({
            by: userId,
            byName: name,
            at: now,
            to: { in: data.clock_in, out: data.clock_out },
            reason,
            ruleNotes: warnings,
          }),
        ],
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: (row as { id: string }).id, warnings };
  });
