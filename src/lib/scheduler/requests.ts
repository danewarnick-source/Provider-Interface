/**
 * A team member's own time-off requests from the phone (My Schedule ›
 * Requests › Time off, B13): send one, or cancel one that's still waiting.
 * Both write from the browser under RLS (staff create their own pending
 * requests and may cancel their own pending ones). Listing them, and what a
 * request would leave, is phone-requests.functions.ts; deciding them is on the
 * server (requests.functions.ts), from Scheduler › Needs you. Give-aways and
 * swaps are give-swap.functions.ts.
 */
import { supabase } from "@/integrations/supabase/client";
import { notify } from "@/lib/scheduler/notify";
import { TIME_OFF_LABEL, type TimeOffType } from "@/lib/scheduler/phone-requests";
import { fmtDay } from "@/lib/scheduler/auth-outlook";

const range = (a: string, b: string) => (a === b ? fmtDay(a) : `${fmtDay(a)} – ${fmtDay(b)}`);

export async function createTimeOffRequest(input: {
  organization_id: string;
  staff_id: string;
  start_date: string;
  end_date: string;
  type: TimeOffType;
  note?: string | null;
}) {
  const { data, error } = await supabase
    .from("time_off_requests")
    .insert({
      organization_id: input.organization_id,
      staff_id: input.staff_id,
      start_date: input.start_date,
      end_date: input.end_date,
      type: input.type,
      note: input.note?.trim() || null,
      status: "pending",
    })
    .select("id")
    .single();
  if (error) throw error;

  // A failed notification is logged and never blocks the request itself.
  await notify(supabase, {
    organization_id: input.organization_id,
    recipient_role: "admin",
    type: "time_off_requested",
    urgency: "normal",
    title: "New time-off request",
    body: `${range(input.start_date, input.end_date)} · ${TIME_OFF_LABEL[input.type]}`,
    link_to: "/dashboard/scheduler/needs?kind=timeoff",
    related_id: data.id,
    related_type: "time_off_request",
  });
}

/** Cancels one of their own requests while it's still waiting. */
export async function cancelTimeOffRequest(id: string, staffId: string) {
  const { data, error } = await supabase
    .from("time_off_requests")
    .update({ status: "cancelled" })
    .eq("id", id)
    .eq("staff_id", staffId)
    .eq("status", "pending")
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("That request was already decided. Reload to see it.");
}
