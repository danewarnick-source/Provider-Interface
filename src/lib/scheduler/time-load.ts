// Reads for Scheduler › Time (B9), run as the signed-in user (RLS applies):
// the week's punches (evv_timesheets whose clock-in falls in the week), the
// start of each linked shift (for the Late pill) and the names of the people
// on them, who reviewed them and who edited them (profiles by id; never an
// organization_members↔profiles embed). Called by components/scheduler/time/.
import { supabase } from "@/integrations/supabase/client";
import { loadStaffNames } from "@/lib/scheduler/staff-lookup";
import type { TimePunch } from "@/lib/scheduler/time-punches";

export type TimeWeek = {
  punches: TimePunch[];
  /** Linked shift id → its start. */
  shiftStart: Record<string, string>;
  /** User id → display name. */
  names: Record<string, string>;
};

const COLUMNS =
  "id, staff_id, client_id, service_type_code, scheduled_shift_id, clock_in_timestamp, clock_out_timestamp, corrected_clock_in, corrected_clock_out, review_status, review_note, reviewed_by, reviewed_at, edit_reason, edited_by, edited_at, edited_by_admin_name, is_edited_by_admin, shift_entry_type, override_reason, edit_audit_history_log";

export async function loadTimeWeek(
  orgId: string,
  range: { startIso: string; endIso: string },
): Promise<TimeWeek> {
  const punches: TimePunch[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("evv_timesheets")
      .select(COLUMNS)
      .eq("organization_id", orgId)
      .gte("clock_in_timestamp", range.startIso)
      .lt("clock_in_timestamp", range.endIso)
      .order("clock_in_timestamp")
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    punches.push(...((data ?? []) as TimePunch[]));
    if ((data ?? []).length < 1000) break;
  }

  const shiftIds = [...new Set(punches.map((p) => p.scheduled_shift_id).filter(Boolean))];
  const shiftStart: Record<string, string> = {};
  for (let i = 0; i < shiftIds.length; i += 200) {
    const { data, error } = await supabase
      .from("scheduled_shifts")
      .select("id, starts_at")
      .in("id", shiftIds.slice(i, i + 200) as string[]);
    if (error) throw new Error(error.message);
    for (const s of data ?? []) shiftStart[s.id] = s.starts_at;
  }

  const people = new Set<string>();
  for (const p of punches) {
    for (const id of [p.staff_id, p.reviewed_by, p.edited_by]) if (id) people.add(id);
  }
  const names: Record<string, string> = {};
  const list = [...people];
  for (let i = 0; i < list.length; i += 200)
    for (const n of await loadStaffNames(supabase, list.slice(i, i + 200))) names[n.id] = n.name;
  return { punches, shiftStart, names };
}
