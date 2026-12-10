import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./use-auth";
import { useCurrentOrg } from "./use-org";
import { toLocalRange } from "@/lib/scheduler/time";
import type { MyShift } from "@/lib/scheduler/phone";

/**
 * The signed-in team member's own published, not-cancelled shifts starting on
 * Denver days `fromDay` through `toDay`, with whether they called out of each.
 * The one read of "my shifts" for My Schedule (Today, Schedule), the staff
 * home's Today card, the caseload grid and the punch pad's code prefill.
 * Invalidate with the ["my-shifts"] prefix.
 */
export function useMyShifts(fromDay: string, toDay: string) {
  const { user } = useAuth();
  const { data: org } = useCurrentOrg();
  return useQuery({
    enabled: !!user?.id && !!org?.organization_id,
    queryKey: ["my-shifts", user?.id, org?.organization_id, fromDay, toDay],
    queryFn: async (): Promise<MyShift[]> => {
      const { startIso, endExclusiveIso } = toLocalRange(fromDay, toDay);
      const { data, error } = await supabase
        .from("scheduled_shifts")
        .select(
          "id, client_id, team_id, service_code, starts_at, ends_at, status, published, confirmed_at, home:team_id(team_name, team_type), clients:client_id(first_name, last_name, teams:team_id(team_name, team_type))",
        )
        .eq("staff_id", user!.id)
        .eq("organization_id", org!.organization_id)
        .eq("published", true)
        .neq("status", "cancelled")
        .gte("starts_at", startIso)
        .lt("starts_at", endExclusiveIso)
        .order("starts_at", { ascending: true });
      if (error) throw error;
      type Home = { team_name: string | null; team_type: string | null } | null;
      const rows = (data ?? []) as unknown as Array<
        Omit<MyShift, "called_out" | "client_name" | "home_name" | "is_host_home"> & {
          home: Home;
          clients: { first_name: string | null; last_name: string | null; teams: Home } | null;
        }
      >;
      const ids = rows.map((r) => r.id);
      const { data: callouts, error: cErr } = ids.length
        ? await supabase
            .from("shift_callouts")
            .select("scheduled_shift_id")
            .eq("staff_id", user!.id)
            .neq("status", "cancelled")
            .in("scheduled_shift_id", ids)
        : { data: [], error: null };
      if (cErr) throw cErr;
      const out = new Set((callouts ?? []).map((c) => c.scheduled_shift_id));
      return rows.map(({ home: own, clients: c, ...r }) => {
        const home = own ?? c?.teams ?? null;
        return {
          ...r,
          called_out: out.has(r.id),
          client_name: c ? [c.first_name, c.last_name].filter(Boolean).join(" ") || null : null,
          home_name: home?.team_name ?? null,
          is_host_home: home?.team_type === "host_home",
        };
      });
    },
  });
}
