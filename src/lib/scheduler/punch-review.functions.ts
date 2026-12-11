// The one punch-fix decision (a staff member's time correction on
// evv_timesheets, review_status 'needs_review'), used by Needs you and by
// Scheduler › Time (B9), through useNeedsActions. Approve makes
// the corrected times the ones that bill (effectiveBillingTimes); "Ask for
// more detail" returns it with a note the staff member sees and can resubmit.
// Also the home-shift notes override (B14, giveNotesOverride from Needs you).
// Needs Timesheets edit; writes through the caller's own login (RLS applies).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireCategory } from "@/lib/access/require";
import { overrideGivenEntry, overridesWaiting } from "@/lib/scheduler/punch-history";
import { loadStaffNames } from "@/lib/scheduler/staff-lookup";

const Input = z
  .object({
    organization_id: z.string().uuid(),
    timesheet_id: z.string().uuid(),
    approve: z.boolean(),
    note: z.string().max(1000).optional(),
  })
  .refine((d) => d.approve || !!d.note?.trim(), {
    message: "Say what detail you need, so they can resubmit.",
  });

export const reviewPunchFix = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.input<typeof Input>) => Input.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!supabase || !userId) return { ok: false };
    await requireCategory(supabase, userId, data.organization_id, "timesheets", "edit");
    const { data: rows, error } = await supabase
      .from("evv_timesheets")
      .update({
        review_status: data.approve ? "approved" : "rejected",
        reviewed_by: userId,
        reviewed_at: new Date().toISOString(),
        ...(data.approve ? {} : { review_note: data.note!.trim() }),
      })
      .eq("id", data.timesheet_id)
      .eq("organization_id", data.organization_id)
      .eq("review_status", "needs_review")
      .select("id");
    if (error) throw new Error(error.message);
    if (!rows?.length)
      throw new Error(
        "That correction was already decided, or you can't edit it. Reload the list.",
      );
    return { ok: true };
  });

const OverrideInput = z.object({
  organization_id: z.string().uuid(),
  timesheet_id: z.string().uuid(),
  reason: z.string().max(1000),
});

/**
 * Give the supervisor override a team member asked for at a home shift's
 * clock-out (B14): one history entry per resident still waiting, with the
 * lead's name and reason. The punch's times never change.
 */
export const giveNotesOverride = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.input<typeof OverrideInput>) => OverrideInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!supabase || !userId) return { ok: false, residents: 0 };
    const reason = data.reason.trim();
    if (reason.length < 3)
      throw new Error("Say why the notes can stay short, so the record shows it.");
    await requireCategory(supabase, userId, data.organization_id, "timesheets", "edit");
    const { data: punch, error } = await supabase
      .from("evv_timesheets")
      .select("id, edit_audit_history_log")
      .eq("id", data.timesheet_id)
      .eq("organization_id", data.organization_id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    const waiting = overridesWaiting(punch?.edit_audit_history_log);
    if (!punch || !waiting.length)
      throw new Error("That override was already given. Reload the list.");
    const [me] = await loadStaffNames(supabase, [userId]);
    const at = new Date().toISOString();
    const log = Array.isArray(punch.edit_audit_history_log) ? punch.edit_audit_history_log : [];
    const { error: upErr } = await supabase
      .from("evv_timesheets")
      .update({
        edit_audit_history_log: [
          ...log,
          ...waiting.map((w) =>
            overrideGivenEntry({
              by: userId,
              byName: me?.name ?? "A lead",
              at,
              clientId: w.clientId,
              clientName: w.clientName,
              reason,
            }),
          ),
        ],
      })
      .eq("id", punch.id);
    if (upErr) throw new Error(upErr.message);
    return { ok: true, residents: waiting.length };
  });
