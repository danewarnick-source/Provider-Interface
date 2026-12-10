// A team member gives away or swaps one of their own shifts from the phone
// (B13, Dane Dec 10). Each checks the shift is the caller's, published, not
// started and not already asked about, then writes the request with the
// caller's login (RLS: staff create their own pending requests).
//
// swapCoworkers: the coworkers who pass the rules for the shift (Find staff's
// rankCandidates, kept when isQualified), first names only. The rule engine
// needs coworkers' facts staff can't read, so it runs with the service role
// and returns nothing else. askSwap re-checks the coworker and tells them; the
// coworker answers in swap-response.functions.ts, and the lead approves in
// Needs you (approveSwap). There is no "anyone" swap: that is a give-away.
//
// giveAwayShift: the whole shift, or its start or end (give-away.ts), to no
// one. The lead splits or keeps it in Needs you (give-away.functions.ts).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { rankCandidates } from "@/lib/scheduler/find-staff.server";
import { canGiveAway, giveAwayProblem, isWhole, partLabel } from "@/lib/scheduler/give-away";
import { shiftWhen } from "@/lib/scheduler/late-punch";
import { notify } from "@/lib/scheduler/notify";
import { firstNames, homeOfShift, tellLeads } from "@/lib/scheduler/phone-requests.server";
import { isQualified } from "@/lib/scheduler/rank-staff";
import { SHIFT_COLUMNS, type ShiftRowIn } from "@/lib/scheduler/shift-guard.server";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

const uuid = z.string().uuid();
const Ref = z.object({ organizationId: uuid, shiftId: uuid });

type MyShiftRow = ShiftRowIn & { id: string; published: boolean };

/** The caller's own published shift, not started, with no request of theirs waiting on it. */
async function myOpenShift(db: Db, orgId: string, userId: string, shiftId: string) {
  const { data, error } = await db
    .from("scheduled_shifts")
    .select(`${SHIFT_COLUMNS}, published`)
    .eq("organization_id", orgId)
    .eq("id", shiftId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const s = data as MyShiftRow | null;
  if (!s || s.staff_id !== userId || !s.published)
    throw new Error("That isn't one of your shifts any more. Reload.");
  if (!canGiveAway(s, new Date())) throw new Error("That shift already started. Call your lead.");
  const { data: waiting, error: wErr } = await db
    .from("shift_swap_requests")
    .select("id")
    .eq("organization_id", orgId)
    .eq("shift_id", s.id)
    .eq("from_staff_id", userId)
    .eq("status", "pending")
    .limit(1);
  if (wErr) throw new Error(wErr.message);
  if (waiting?.length) throw new Error("You already asked about this shift. Wait for an answer.");
  return s;
}

async function qualified(orgId: string, userId: string, s: MyShiftRow) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const ranked = (await rankCandidates(supabaseAdmin, orgId, s)).filter(
    (c) => isQualified(c) && c.staffId !== userId,
  );
  const names = await firstNames(
    supabaseAdmin,
    ranked.map((c) => c.staffId),
  );
  return ranked.map((c) => ({
    id: c.staffId,
    name: names[c.staffId] || "Coworker",
    hours: c.hoursThisWeek,
  }));
}

export type SwapCoworker = { id: string; name: string; hours: number };

export const swapCoworkers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.input<typeof Ref>) => Ref.parse(d))
  .handler(async ({ data, context }): Promise<SwapCoworker[]> => {
    const { supabase, userId } = context;
    if (!supabase || !userId) return [];
    const s = await myOpenShift(supabase, data.organizationId, userId, data.shiftId);
    return qualified(data.organizationId, userId, s);
  });

export const askSwap = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.input<typeof Ref> & { toStaffId: string; note?: string | null }) =>
    Ref.extend({ toStaffId: uuid, note: z.string().max(500).nullable().optional() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!supabase || !userId) throw new Error("Sign in again to ask for a swap.");
    const org = data.organizationId;
    const s = await myOpenShift(supabase, org, userId, data.shiftId);
    const pick = (await qualified(org, userId, s)).find((c) => c.id === data.toStaffId);
    if (!pick) throw new Error("They can't take this shift any more. Pick someone else.");
    const { data: row, error } = await supabase
      .from("shift_swap_requests")
      .insert({
        organization_id: org,
        shift_id: s.id,
        from_staff_id: userId,
        to_staff_id: pick.id,
        kind: "swap",
        note: data.note?.trim() || null,
        status: "pending",
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    await notify(supabase, {
      organization_id: org,
      recipient_role: "staff",
      recipient_user_id: pick.id,
      type: "swap_request",
      urgency: "normal",
      title: "A coworker asked you to take a shift",
      body: `${(s.service_code ?? "").toUpperCase()} · ${shiftWhen(s)}. Accept or decline on My Schedule.`,
      link_to: "/dashboard/schedule?tab=requests",
      related_id: (row as { id: string }).id,
      related_type: "shift_swap_request",
    });
    return { name: pick.name };
  });

const ms = (iso: string) => new Date(iso).getTime();

export const giveAwayShift = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: z.input<typeof Ref> & { partStartsAt?: string | null; partEndsAt?: string | null }) =>
      Ref.extend({
        partStartsAt: z.string().datetime({ offset: true }).nullable().optional(),
        partEndsAt: z.string().datetime({ offset: true }).nullable().optional(),
      }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!supabase || !userId) throw new Error("Sign in again to give away a shift.");
    const org = data.organizationId;
    const s = await myOpenShift(supabase, org, userId, data.shiftId);
    const asked =
      data.partStartsAt && data.partEndsAt
        ? { starts_at: data.partStartsAt, ends_at: data.partEndsAt }
        : null;
    const problem = giveAwayProblem(s, asked, new Date());
    if (problem) throw new Error(problem);
    const part = asked && !isWhole(s, asked) ? asked : null;
    const { data: row, error } = await supabase
      .from("shift_swap_requests")
      .insert({
        organization_id: org,
        shift_id: s.id,
        from_staff_id: userId,
        to_staff_id: null,
        kind: "give_away",
        part_starts_at: part ? new Date(ms(part.starts_at)).toISOString() : null,
        part_ends_at: part ? new Date(ms(part.ends_at)).toISOString() : null,
        status: "pending",
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const home = await homeOfShift(supabaseAdmin, s);
    await tellLeads(supabase, supabaseAdmin, org, home ? [home] : [], userId, {
      type: "swap_request",
      title: "Give-away to decide",
      body: `A team member asked to give away ${partLabel(s, part)} of a ${(s.service_code ?? "").toUpperCase()} shift, ${shiftWhen(s)}. Split it or keep it in Needs you.`,
      link_to: "/dashboard/scheduler/needs?kind=give_away",
      related_id: (row as { id: string }).id,
      related_type: "shift_give_away",
    });
    return { ok: true };
  });
