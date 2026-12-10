// Host away (B7b) from the board's Clients view, Settings › Homes and Needs
// you. A host's days away are the host's time off: "Host away…" saves an
// APPROVED time off of type host_away for the home's lead (refused with "Set
// the host first" when the home has none) or changes the dates of one already
// recorded. From Needs you: add coverage shifts (host-away.server.ts: rule
// engine, open, offered; coverage = 'shifts') or record that the residents
// stay somewhere else (coverage = 'elsewhere'). Cancelling coverage outside
// changed dates is the board's cancelShift (kept on record). Every write needs
// scheduling edit and runs as the caller (time off RLS: admins and managers).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireCategory } from "@/lib/access/require";
import {
  addCoverageShifts,
  loadHostAwayFacts,
  loadHostHome,
  type HostHomeAway,
} from "@/lib/scheduler/host-away.server";

const uuid = z.string().uuid();
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.");
const HomeRef = z.object({ organization_id: uuid, team_id: uuid });
const PeriodRef = HomeRef.extend({ time_off_id: uuid });
const Save = HomeRef.extend({
  /** Set to change the dates of a period already recorded. */
  id: uuid.optional(),
  start_date: ymd,
  end_date: ymd,
  note: z.string().max(500).optional(),
}).refine((d) => d.end_date >= d.start_date, {
  message: "The last day away is before the first. Fix the dates.",
});

export const loadHostAway = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.input<typeof HomeRef>) => HomeRef.parse(d))
  .handler(async ({ data, context }): Promise<HostHomeAway | null> => {
    const { supabase, userId } = context;
    if (!supabase || !userId) return null;
    await requireCategory(supabase, userId, data.organization_id, "scheduling", "view");
    return loadHostAwayFacts(supabase, data.organization_id, data.team_id);
  });

export const saveHostAway = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.input<typeof Save>) => Save.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!supabase || !userId) return { id: "" };
    const org = data.organization_id;
    await requireCategory(supabase, userId, org, "scheduling", "edit");
    const home = await loadHostHome(supabase, org, data.team_id);
    if (!home.manager_id) throw new Error("Set the host first: this home has no host.");
    const fields = {
      start_date: data.start_date,
      end_date: data.end_date,
      note: data.note?.trim() || null,
    };
    if (data.id) {
      const { data: rows, error } = await supabase
        .from("time_off_requests")
        .update(fields)
        .eq("id", data.id)
        .eq("organization_id", org)
        .eq("staff_id", home.manager_id)
        .eq("status", "approved")
        .select("id");
      if (error) throw new Error(error.message);
      if (!rows?.length) throw new Error("That host away period changed. Reload and try again.");
      return { id: data.id };
    }
    const now = new Date().toISOString();
    const { data: row, error } = await supabase
      .from("time_off_requests")
      .insert({
        ...fields,
        organization_id: org,
        staff_id: home.manager_id,
        type: "host_away",
        status: "approved",
        decided_by: userId,
        decided_at: now,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: row.id };
  });

export const addHostCoverage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.input<typeof PeriodRef>) => PeriodRef.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!supabase || !userId) return { shifts: 0, people: 0 };
    await requireCategory(supabase, userId, data.organization_id, "scheduling", "edit");
    return addCoverageShifts(
      supabase,
      data.organization_id,
      userId,
      data.time_off_id,
      data.team_id,
    );
  });

export const hostStaysElsewhere = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.input<typeof PeriodRef>) => PeriodRef.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!supabase || !userId) return { ok: false };
    const org = data.organization_id;
    await requireCategory(supabase, userId, org, "scheduling", "edit");
    const home = await loadHostHome(supabase, org, data.team_id);
    if (!home.manager_id) throw new Error("Set the host first: this home has no host.");
    const { data: rows, error } = await supabase
      .from("time_off_requests")
      .update({ coverage: "elsewhere" })
      .eq("id", data.time_off_id)
      .eq("organization_id", org)
      .eq("staff_id", home.manager_id)
      .eq("status", "approved")
      .select("id");
    if (error) throw new Error(error.message);
    if (!rows?.length) throw new Error("That host away period changed. Reload and try again.");
    return { ok: true };
  });
