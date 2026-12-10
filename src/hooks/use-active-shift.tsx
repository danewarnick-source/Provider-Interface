import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./use-auth";
import { isStaleOpenPunch } from "@/lib/scheduler/open-punch";

export type ActiveShift = {
  id: string;
  /** Null on a home-shift punch (B14): it names the home, not a client. */
  client_id: string | null;
  /** The client's name, or the home's on a home-shift punch. */
  client_name: string;
  scheduled_shift_id: string | null;
  /** A Home_Shift punch: clock out from /dashboard/home-shift/$shiftId. */
  home_shift: boolean;
  service_type_code: string;
  clock_in_timestamp: string;
  evv_live: boolean;
};

export type StaleOpenPunch = ActiveShift;

type OpenPunch = ActiveShift & { stale: boolean };

function useOpenPunch<T>(select: (p: OpenPunch | null) => T) {
  const { user } = useAuth();

  return useQuery({
    enabled: !!user?.id,
    queryKey: ["active-shift", user?.id],
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    select,
    queryFn: async (): Promise<OpenPunch | null> => {
      const { data, error } = await supabase
        .from("evv_timesheets")
        .select(
          "id, client_id, service_type_code, clock_in_timestamp, gps_in_coordinates, shift_entry_type, scheduled_shift_id, clients:client_id(first_name, last_name), shift:scheduled_shift_id(home:team_id(team_name))",
        )
        .eq("staff_id", user!.id)
        .is("clock_out_timestamp", null)
        .order("clock_in_timestamp", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const row = data as unknown as {
        id: string;
        client_id: string | null;
        service_type_code: string;
        clock_in_timestamp: string;
        gps_in_coordinates: { latitude?: number; longitude?: number } | null;
        shift_entry_type: string | null;
        scheduled_shift_id: string | null;
        clients: { first_name: string; last_name: string } | null;
        shift: { home: { team_name: string | null } | null } | null;
      };
      const home = row.shift_entry_type === "Home_Shift";
      return {
        id: row.id,
        client_id: row.client_id,
        scheduled_shift_id: row.scheduled_shift_id,
        home_shift: home,
        service_type_code: row.service_type_code,
        clock_in_timestamp: row.clock_in_timestamp,
        evv_live: !!row.gps_in_coordinates?.latitude,
        stale: isStaleOpenPunch(row.clock_in_timestamp),
        client_name: home
          ? row.shift?.home?.team_name || "Home shift"
          : row.clients
            ? `${row.clients.first_name} ${row.clients.last_name}`.trim()
            : "Client",
      };
    },
  });
}

/**
 * Single global source for the staff member's currently-open EVV timesheet.
 * Drives the persistent clocked-in status bar, caseload "on the clock" badge,
 * and the Time Clock screen so they all share the same client/code/timer.
 * An open punch left over from a previous day is NOT the current shift; see
 * useStaleOpenPunch.
 */
export function useActiveShift() {
  return useOpenPunch((p): ActiveShift | null => (p && !p.stale ? p : null));
}

/** An open punch from a previous day that needs fixing ("You have an open punch from <date>"). */
export function useStaleOpenPunch() {
  return useOpenPunch((p): StaleOpenPunch | null => (p && p.stale ? p : null));
}
