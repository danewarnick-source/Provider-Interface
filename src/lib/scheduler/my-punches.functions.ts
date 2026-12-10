// A team member's own punch fixes and missed punches (B13, Dane Dec 10: they
// always wait for the lead). Both write through the caller's own login after
// checking the punch or shift is theirs (RLS: staff update and insert their
// own evv_timesheets rows). The lead sees them as Fix waiting in Scheduler ›
// Time and as a Punch fix in Needs you, and decides with reviewPunchFix.
//
// fixMyPunch: "Fix it" on My Schedule › Me, and the punch pad's correction at
// clock-out. Writes corrected_clock_in/out, edit_reason, edited_by/at and
// review_status 'needs_review', and appends a staff_correction_request entry.
// Never writes clock_*, raw_* or rounded_*.
//
// addMissedPunch: "I forgot to clock in". Inserts a Manual_Entry punch for the
// caller, status 'Pending', review_status 'needs_review' (never Approved), on
// one of their own shifts when picked (client and code come from it).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { padMemberId } from "@/lib/evv-codes";
import { fixBlocked, myPunchProblem, type MyPunch } from "@/lib/scheduler/my-punches";
import { staffAddedEntry, staffFixEntry } from "@/lib/scheduler/punch-history";

const uuid = z.string().uuid();
const iso = z.string().datetime({ offset: true });

/** A minute or two of clock drift between the phone and the server is not "the future". */
const soon = () => new Date(Date.now() + 2 * 60_000);

function check(inIso: string, outIso: string, reason: string) {
  const problem = myPunchProblem(inIso, outIso, reason, soon());
  if (problem) throw new Error(problem);
}

const FixInput = z.object({
  organization_id: uuid,
  timesheet_id: uuid,
  clock_in: iso,
  clock_out: iso,
  reason: z.string().max(1000),
});

export const fixMyPunch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.input<typeof FixInput>) => FixInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!supabase || !userId) throw new Error("Sign in again to fix your punch.");
    check(data.clock_in, data.clock_out, data.reason);
    const { data: row, error } = await supabase
      .from("evv_timesheets")
      .select(
        "id, staff_id, client_id, service_type_code, scheduled_shift_id, clock_in_timestamp, clock_out_timestamp, corrected_clock_in, corrected_clock_out, review_status, review_note, is_edited_by_admin, shift_entry_type, override_reason, edit_reason, edit_audit_history_log",
      )
      .eq("id", data.timesheet_id)
      .eq("organization_id", data.organization_id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row || row.staff_id !== userId) throw new Error("That isn't one of your punches. Reload.");
    const blocked = fixBlocked(row as MyPunch, new Date());
    if (blocked) throw new Error(blocked);
    const now = new Date().toISOString();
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
        review_status: "needs_review",
        edit_audit_history_log: [
          ...prior,
          staffFixEntry({
            by: userId,
            at: now,
            from: { in: row.clock_in_timestamp, out: row.clock_out_timestamp },
            to: { in: data.clock_in, out: data.clock_out },
            reason,
          }),
        ],
      })
      .eq("id", row.id)
      .eq("staff_id", userId)
      .select("id");
    if (upErr) throw new Error(upErr.message);
    if (!saved?.length) throw new Error("Your fix wasn't saved. Reload and try again.");
    return { ok: true };
  });

const AddInput = z.object({
  organization_id: uuid,
  shift_id: uuid.nullable().optional(),
  client_id: uuid.nullable().optional(),
  service_code: z.string().max(16).nullable().optional(),
  clock_in: iso,
  clock_out: iso,
  reason: z.string().max(1000),
});

export const addMissedPunch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.input<typeof AddInput>) => AddInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!supabase || !userId) throw new Error("Sign in again to add your punch.");
    const org = data.organization_id;
    check(data.clock_in, data.clock_out, data.reason);
    const reason = data.reason.trim();

    let shift: { id: string; client_id: string | null; service_code: string | null } | null = null;
    if (data.shift_id) {
      const { data: s, error } = await supabase
        .from("scheduled_shifts")
        .select("id, staff_id, client_id, service_code, status")
        .eq("organization_id", org)
        .eq("id", data.shift_id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!s || s.staff_id !== userId || s.status === "cancelled")
        throw new Error("Pick one of your own shifts, or no shift.");
      const { data: has, error: hErr } = await supabase
        .from("evv_timesheets")
        .select("id")
        .eq("organization_id", org)
        .eq("scheduled_shift_id", s.id)
        .limit(1);
      if (hErr) throw new Error(hErr.message);
      if (has?.length) throw new Error("This shift already has a punch. Use Fix it on that punch.");
      shift = s;
    }
    const clientId = shift?.client_id ?? data.client_id ?? null;
    const code = (shift?.service_code ?? data.service_code ?? "").trim().toUpperCase();
    if (!clientId) throw new Error("Pick the client this time was for.");
    if (!code) throw new Error("Pick the service code.");

    const [{ data: orgRow }, { data: client }] = await Promise.all([
      supabase.from("organizations").select("dhhs_provider_id").eq("id", org).maybeSingle(),
      supabase
        .from("clients")
        .select("id, medicaid_id")
        .eq("id", clientId)
        .eq("organization_id", org)
        .maybeSingle(),
    ]);
    if (!client) throw new Error("Pick a client you support.");
    const now = new Date().toISOString();
    const { error } = await supabase.from("evv_timesheets").insert({
      organization_id: org,
      staff_id: userId,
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
        (client as { medicaid_id: string | null }).medicaid_id ?? "",
      ),
      shift_entry_type: "Manual_Entry",
      status: "Pending",
      review_status: "needs_review",
      is_edited_by_admin: false,
      edited_by: userId,
      edited_at: now,
      edit_reason: reason,
      edit_audit_history_log: [
        staffAddedEntry({
          by: userId,
          at: now,
          to: { in: data.clock_in, out: data.clock_out },
          reason,
        }),
      ],
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
