// The lead's answer to a give-away from Needs you (B13): "Split and offer the
// part" or "Keep whole shift". Each checks Scheduling edit, then the swap
// approver for the shift's home (B2 Settings › Approvals, requireApprover, the
// same setting as swaps), and writes with the caller's own login. Split runs
// give-away.server.ts (rule engine, recorded change, offer). The team member
// is told either way; texts never name a client. Requests are made on the
// phone (give-swap.functions.ts).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireCategory } from "@/lib/access/require";
import { fmtSpan } from "@/lib/scheduler/board-model";
import { giveAwayProblem, partLabel, splitShift } from "@/lib/scheduler/give-away";
import { splitGiveAway } from "@/lib/scheduler/give-away.server";
import { shiftWhen } from "@/lib/scheduler/late-punch";
import { notify } from "@/lib/scheduler/notify";
import { loadSwapShift, requireApprover } from "@/lib/scheduler/requests.server";

const uuid = z.string().uuid();
const Ref = z.object({ organization_id: uuid, request_id: uuid });

type GiveAway = {
  id: string;
  shift_id: string;
  from_staff_id: string;
  part_starts_at: string | null;
  part_ends_at: string | null;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function load(supabase: any, org: string, userId: string, id: string) {
  const access = await requireCategory(supabase, userId, org, "scheduling", "edit");
  const { data, error } = await supabase
    .from("shift_swap_requests")
    .select("id, shift_id, from_staff_id, part_starts_at, part_ends_at, kind, status")
    .eq("id", id)
    .eq("organization_id", org)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data || data.kind !== "give_away" || data.status !== "pending")
    throw new Error("That give-away was already decided.");
  const req = data as GiveAway;
  const shift = await loadSwapShift(supabase, org, req.shift_id);
  await requireApprover(supabase, org, userId, access, "swap", [shift]);
  const part =
    req.part_starts_at && req.part_ends_at
      ? { starts_at: req.part_starts_at, ends_at: req.part_ends_at }
      : null;
  return { req, shift, part };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function decide(supabase: any, org: string, userId: string, id: string, status: string) {
  const { data, error } = await supabase
    .from("shift_swap_requests")
    .update({ status, decided_by: userId, decided_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", org)
    .eq("status", "pending")
    .select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("That give-away was already decided.");
}

const told = (org: string, to: string, id: string) => ({
  organization_id: org,
  recipient_role: "staff",
  recipient_user_id: to,
  urgency: "normal",
  link_to: "/dashboard/schedule",
  related_id: id,
  related_type: "shift_give_away",
});

export const splitGiveAwayRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.input<typeof Ref>) => Ref.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!supabase || !userId) return { ok: false, warnings: [] as string[], offered: 0 };
    const org = data.organization_id;
    const { req, shift, part } = await load(supabase, org, userId, data.request_id);
    if (shift.staff_id !== req.from_staff_id)
      throw new Error("They aren't on that shift any more. Keep the whole shift to close this.");
    const problem = giveAwayProblem(shift, part, new Date());
    if (problem)
      throw new Error(`${problem} Keep the whole shift to close this, or edit it on the board.`);
    const split = splitShift(shift, part);
    const r = await splitGiveAway(supabase, org, userId, shift, split);
    await decide(supabase, org, userId, req.id, "approved");
    const what = `${(shift.service_code ?? "").toUpperCase()} · ${shiftWhen(shift)}`;
    await notify(supabase, {
      ...told(org, req.from_staff_id, req.id),
      type: "swap_approved",
      title: "Give-away approved",
      body: split
        ? `${what}: you keep ${fmtSpan(split.kept)}. ${partLabel(shift, split.given)} is open for someone else.`
        : `${what} is off your schedule.`,
    });
    return { ok: true, ...r };
  });

export const keepGiveAwayRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.input<typeof Ref>) => Ref.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!supabase || !userId) return { ok: false };
    const org = data.organization_id;
    const { req, shift, part } = await load(supabase, org, userId, data.request_id);
    await decide(supabase, org, userId, req.id, "denied");
    await notify(supabase, {
      ...told(org, req.from_staff_id, req.id),
      type: "swap_request",
      title: "Give-away not approved",
      body: `${(shift.service_code ?? "").toUpperCase()} · ${shiftWhen(shift)}: ${partLabel(shift, part)} stays yours. Talk to your lead if you can't make it.`,
    });
    return { ok: true };
  });
