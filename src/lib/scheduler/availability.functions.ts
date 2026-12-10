// Saving a team member's own availability from the phone (B13, Requests ›
// Availability; staff_availability, owned by Team members). Takes effect at
// once with no approval (Dane, Dec 10): the board greys the days and the rule
// engine warns (availability.ts). The person's leads are told (the homes
// where they support a client, phone-requests.server.ts), or the office when
// there is none. Writes with the caller's own login (RLS: own row). The read
// is useMyAvailability (components/scheduler/phone/use-availability.ts).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { availabilityProblem, availabilitySummary } from "@/lib/scheduler/availability";
import { homesOfStaff, tellLeads } from "@/lib/scheduler/phone-requests.server";
import { loadStaffNames } from "@/lib/scheduler/staff-lookup";

const Input = z.object({
  organizationId: z.string().uuid(),
  unavailableWeekdays: z.array(z.number().int().min(0).max(6)).max(7),
  offWeekendStart: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  maxHoursWeek: z.number().nullable(),
});

export const saveMyAvailability = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.input<typeof Input>) => Input.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!supabase || !userId) throw new Error("Sign in again to save.");
    const a = {
      unavailableWeekdays: [...new Set(data.unavailableWeekdays)].sort(),
      offWeekendStart: data.offWeekendStart,
      maxHoursWeek: data.maxHoursWeek,
    };
    const problem = availabilityProblem(a);
    if (problem) throw new Error(problem);
    const org = data.organizationId;
    const { error } = await supabase.from("staff_availability").upsert(
      {
        organization_id: org,
        staff_id: userId,
        unavailable_weekdays: a.unavailableWeekdays,
        off_weekend_start: a.offWeekendStart,
        max_hours_week: a.maxHoursWeek,
        updated_by: userId,
      },
      { onConflict: "organization_id,staff_id" },
    );
    if (error) throw new Error(error.message);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [homes, [me]] = await Promise.all([
      homesOfStaff(supabaseAdmin, org, userId),
      loadStaffNames(supabaseAdmin, [userId]),
    ]);
    await tellLeads(supabase, supabaseAdmin, org, homes, userId, {
      type: "time_off_requested",
      title: "Availability changed",
      body: `${me?.name ?? "A team member"}: ${availabilitySummary(a)}. It's on the board now.`,
      link_to: "/dashboard/scheduler?view=staff",
      related_id: userId,
      related_type: "staff_availability",
    });
    return { ok: true };
  });
