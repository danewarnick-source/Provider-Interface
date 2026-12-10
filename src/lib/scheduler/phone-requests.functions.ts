// My Schedule › Requests reads (B13), run as the signed-in team member:
// previewTimeOff (the shifts a time-off request would leave, before sending;
// requests.server.ts shiftsOnDays over their own shifts) and myRequests
// (their time off, their give-aways and swaps, and swaps coworkers asked them
// to take). A coworker's shift and first name come from the service role,
// because staff RLS can't read them; only the caller's own requests or ones
// addressed to them are looked up. myClientNames gives Me › My punches the
// first names of the caller's own clients. Words are phone-requests.ts. Writes:
// time off from the browser (requests.ts), give-aways and swaps in
// give-swap.functions.ts, answers in swap-response.functions.ts.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { AffectedShift } from "@/lib/scheduler/phone-requests";
import { MY_PUNCH_DAYS } from "@/lib/scheduler/my-punches";
import { firstNames } from "@/lib/scheduler/phone-requests.server";
import { shiftsOnDays } from "@/lib/scheduler/requests.server";
import { rows } from "@/lib/scheduler/rule-staff-facts.server";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

const uuid = z.string().uuid();
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

type Placed = { team_id?: string | null; client_id?: string | null };

/** "Maple House" for a home shift, else the client's first name. */
async function placeNames(admin: Db, list: readonly Placed[]) {
  const teamIds = [...new Set(list.map((s) => s.team_id).filter((x): x is string => !!x))];
  const clientIds = [...new Set(list.map((s) => s.client_id).filter((x): x is string => !!x))];
  const [teams, clients] = await Promise.all([
    teamIds.length
      ? rows<{ id: string; team_name: string }>(
          admin.from("teams").select("id, team_name").in("id", teamIds),
        )
      : [],
    clientIds.length
      ? rows<{ id: string; first_name: string | null }>(
          admin.from("clients").select("id, first_name").in("id", clientIds),
        )
      : [],
  ]);
  const team = new Map(teams.map((t) => [t.id, t.team_name]));
  const client = new Map(clients.map((c) => [c.id, c.first_name ?? ""]));
  return (s: Placed) =>
    (s.team_id && team.get(s.team_id)) || (s.client_id && client.get(s.client_id)) || "";
}

export const previewTimeOff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { organizationId: string; from: string; to: string }) =>
    z.object({ organizationId: uuid, from: ymd, to: ymd }).parse(d),
  )
  .handler(async ({ data, context }): Promise<AffectedShift[]> => {
    const { supabase, userId } = context;
    if (!supabase || !userId || data.to < data.from) return [];
    const shifts = await shiftsOnDays(supabase, data.organizationId, userId, data.from, data.to);
    if (!shifts.length) return [];
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const place = await placeNames(supabaseAdmin, shifts);
    return shifts.map((s) => ({ starts_at: s.starts_at, ends_at: s.ends_at, place: place(s) }));
  });

export type MyTimeOff = {
  id: string;
  start_date: string;
  end_date: string;
  type: string;
  note: string | null;
  status: string;
};
export type MySwap = {
  id: string;
  shift_id: string;
  kind: string;
  status: string;
  partner_status: string;
  partner: string | null;
  starts_at: string;
  ends_at: string;
  place: string;
  part_starts_at: string | null;
  part_ends_at: string | null;
};
export type SwapAsk = {
  id: string;
  from: string;
  starts_at: string;
  ends_at: string;
  place: string;
};

type SwapRow = {
  id: string;
  shift_id: string;
  kind: string;
  status: string;
  partner_status: string;
  from_staff_id: string;
  to_staff_id: string | null;
  part_starts_at: string | null;
  part_ends_at: string | null;
};

export const myRequests = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { organizationId: string }) => z.object({ organizationId: uuid }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const empty = { timeOff: [] as MyTimeOff[], mine: [] as MySwap[], asks: [] as SwapAsk[] };
    if (!supabase || !userId) return empty;
    const org = data.organizationId;
    const SWAP_COLS =
      "id, shift_id, kind, status, partner_status, from_staff_id, to_staff_id, part_starts_at, part_ends_at";
    const [timeOff, mine, asks] = await Promise.all([
      rows<MyTimeOff>(
        supabase
          .from("time_off_requests")
          .select("id, start_date, end_date, type, note, status")
          .eq("organization_id", org)
          .eq("staff_id", userId)
          .order("created_at", { ascending: false })
          .limit(20),
      ),
      rows<SwapRow>(
        supabase
          .from("shift_swap_requests")
          .select(SWAP_COLS)
          .eq("organization_id", org)
          .eq("from_staff_id", userId)
          .order("created_at", { ascending: false })
          .limit(20),
      ),
      rows<SwapRow>(
        supabase
          .from("shift_swap_requests")
          .select(SWAP_COLS)
          .eq("organization_id", org)
          .eq("to_staff_id", userId)
          .eq("status", "pending")
          .eq("partner_status", "pending"),
      ),
    ]);
    const all = [...mine, ...asks];
    if (!all.length) return { ...empty, timeOff };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const shifts = await rows<Placed & { id: string; starts_at: string; ends_at: string }>(
      supabaseAdmin
        .from("scheduled_shifts")
        .select("id, team_id, client_id, starts_at, ends_at")
        .eq("organization_id", org)
        .in("id", [...new Set(all.map((r) => r.shift_id))]),
    );
    const [place, names] = await Promise.all([
      placeNames(supabaseAdmin, shifts),
      firstNames(supabaseAdmin, [
        ...new Set(
          all.flatMap((r) => [r.from_staff_id, r.to_staff_id]).filter((x): x is string => !!x),
        ),
      ]),
    ]);
    const shiftOf = new Map(shifts.map((s) => [s.id, s]));
    const at = (r: SwapRow) => {
      const s = shiftOf.get(r.shift_id);
      return s ? { starts_at: s.starts_at, ends_at: s.ends_at, place: place(s) } : null;
    };
    return {
      timeOff,
      mine: mine.flatMap((r): MySwap[] => {
        const s = at(r);
        if (!s) return [];
        return [
          {
            id: r.id,
            shift_id: r.shift_id,
            kind: r.kind,
            status: r.status,
            partner_status: r.partner_status,
            partner: r.to_staff_id ? (names[r.to_staff_id] ?? null) : null,
            part_starts_at: r.part_starts_at,
            part_ends_at: r.part_ends_at,
            ...s,
          },
        ];
      }),
      asks: asks.flatMap((r): SwapAsk[] => {
        const s = at(r);
        return s ? [{ id: r.id, from: names[r.from_staff_id] ?? "", ...s }] : [];
      }),
    };
  });

/**
 * First names of the clients on the caller's own punches from the last 30
 * days and on their own staff_assignments (Me › My punches and the missed
 * punch form). Only those clients; the service role reads the names.
 */
export const myClientNames = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { organizationId: string }) => z.object({ organizationId: uuid }).parse(d))
  .handler(async ({ data, context }): Promise<Record<string, string>> => {
    const { supabase, userId } = context;
    if (!supabase || !userId) return {};
    const since = new Date(Date.now() - (MY_PUNCH_DAYS + 1) * 86_400_000).toISOString();
    const [punches, assigned] = await Promise.all([
      rows<{ client_id: string | null }>(
        supabase
          .from("evv_timesheets")
          .select("client_id")
          .eq("organization_id", data.organizationId)
          .eq("staff_id", userId)
          .gte("clock_in_timestamp", since),
      ),
      rows<{ client_id: string }>(
        supabase
          .from("staff_assignments")
          .select("client_id")
          .eq("organization_id", data.organizationId)
          .eq("staff_id", userId),
      ),
    ]);
    const ids = [
      ...new Set([...punches, ...assigned].map((r) => r.client_id).filter((x): x is string => !!x)),
    ];
    if (!ids.length) return {};
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const clients = await rows<{ id: string; first_name: string | null }>(
      supabaseAdmin
        .from("clients")
        .select("id, first_name")
        .eq("organization_id", data.organizationId)
        .in("id", ids),
    );
    return Object.fromEntries(clients.map((c) => [c.id, c.first_name ?? ""]));
  });
