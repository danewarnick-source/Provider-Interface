// The team member phone's server calls (B12, My Schedule): Confirm / Confirm
// all, who else is on a shift, and the caller's own card alerts. Each runs as
// the signed-in team member and acts only on their own shifts. Who else is on
// reads coworkers' shifts with the service role, because staff RLS can't see a
// coworker's shift at a home, and returns first names and times only. Pure
// logic is in phone.ts; the 14-day card rule is needs-cards.ts.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { cardFindings } from "@/lib/scheduler/needs-cards";
import { needsWindow } from "@/lib/scheduler/needs-items";
import { othersOn, type AlsoOn, type CoworkerShift } from "@/lib/scheduler/phone";
import { loadStaff, rows } from "@/lib/scheduler/rule-staff-facts.server";
import type { StaffFacts } from "@/lib/scheduler/rules-types";
import { dayKey, parseLocalDate } from "@/lib/scheduler/time";

const uuid = z.string().uuid();

/** Sets confirmed_at on the caller's own published shifts. Returns how many were confirmed. */
export const confirmMyShifts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { organizationId: string; shiftIds: string[] }) =>
    z.object({ organizationId: uuid, shiftIds: z.array(uuid).min(1).max(100) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!supabase || !userId) throw new Error("Sign in again to confirm.");
    const found = await rows<{
      id: string;
      staff_id: string | null;
      published: boolean;
      status: string;
      confirmed_at: string | null;
    }>(
      supabase
        .from("scheduled_shifts")
        .select("id, staff_id, published, status, confirmed_at")
        .eq("organization_id", data.organizationId)
        .in("id", data.shiftIds),
    );
    const ids = found
      .filter(
        (s) => s.staff_id === userId && s.published && s.status !== "cancelled" && !s.confirmed_at,
      )
      .map((s) => s.id);
    if (!ids.length) {
      if (found.some((s) => s.staff_id === userId && s.confirmed_at)) return { confirmed: 0 };
      throw new Error(
        "You can confirm only your own published shifts. Reload to see your schedule.",
      );
    }
    const { data: updated, error } = await supabase
      .from("scheduled_shifts")
      .update({ confirmed_at: new Date().toISOString() })
      .in("id", ids)
      .eq("staff_id", userId)
      .is("confirmed_at", null)
      .select("id");
    if (error) throw new Error(error.message);
    return { confirmed: updated?.length ?? 0 };
  });

/** First names and times of coworkers on at the same home or with the same client, for one of the caller's shifts. */
export const whoElseOn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { organizationId: string; shiftId: string }) =>
    z.object({ organizationId: uuid, shiftId: uuid }).parse(d),
  )
  .handler(async ({ data, context }): Promise<AlsoOn[]> => {
    const { supabase, userId } = context;
    if (!supabase || !userId) return [];
    const { data: mine, error } = await supabase
      .from("scheduled_shifts")
      .select("id, staff_id, team_id, client_id, starts_at, ends_at")
      .eq("id", data.shiftId)
      .eq("organization_id", data.organizationId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    // Only for a shift the caller is on.
    if (!mine || mine.staff_id !== userId || (!mine.team_id && !mine.client_id)) return [];
    const place = [
      mine.team_id ? `team_id.eq.${mine.team_id}` : null,
      mine.client_id ? `client_id.eq.${mine.client_id}` : null,
    ].filter(Boolean);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const shifts = await rows<CoworkerShift>(
      supabaseAdmin
        .from("scheduled_shifts")
        .select("id, staff_id, team_id, client_id, starts_at, ends_at, status, published")
        .eq("organization_id", data.organizationId)
        .eq("published", true)
        .neq("status", "cancelled")
        .not("staff_id", "is", null)
        .lt("starts_at", mine.ends_at)
        .gt("ends_at", mine.starts_at)
        .or(place.join(",")),
    );
    const staffIds = [
      ...new Set(shifts.map((s) => s.staff_id).filter((x): x is string => !!x && x !== userId)),
    ];
    const people = staffIds.length
      ? await rows<{ id: string; first_name: string | null; full_name: string | null }>(
          supabaseAdmin.from("profiles").select("id, first_name, full_name").in("id", staffIds),
        )
      : [];
    const names = Object.fromEntries(people.map((p) => [p.id, p.first_name || p.full_name || ""]));
    return othersOn(mine, shifts, names);
  });

export type MyCardAlert = { key: string; label: string; expiresOn: string; expired: boolean };

/** The caller's cards expiring within 14 days (or expired) that their upcoming shifts need. */
export const myCardAlerts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { organizationId: string }) => z.object({ organizationId: uuid }).parse(d))
  .handler(async ({ data, context }): Promise<MyCardAlert[]> => {
    const { supabase, userId } = context;
    if (!supabase || !userId) return [];
    const now = new Date();
    const today = dayKey(now);
    const upcoming = await rows<{
      staff_id: string | null;
      service_code: string | null;
      starts_at: string;
    }>(
      supabase
        .from("scheduled_shifts")
        .select("staff_id, service_code, starts_at")
        .eq("organization_id", data.organizationId)
        .eq("staff_id", userId)
        .neq("status", "cancelled")
        .gt("starts_at", now.toISOString())
        .lt("starts_at", parseLocalDate(needsWindow(today).until).toISOString()),
    );
    if (!upcoming.length) return [];
    const { staff, evidence } = await loadStaff(supabase, data.organizationId, [userId], {});
    const me = (staff as Record<string, StaffFacts>)[userId];
    if (!me) return [];
    return cardFindings([me], upcoming, evidence, today).map((c) => ({
      key: c.key,
      label: c.label,
      expiresOn: c.expiresOn,
      expired: c.expired,
    }));
  });
