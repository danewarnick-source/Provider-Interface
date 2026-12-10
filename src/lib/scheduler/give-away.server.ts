// The split of an approved give-away (B13), on the server. The whole shift:
// the person comes off and the shift is open. Part of it: their shift is
// shortened to the part they keep and a new open shift is made for the part
// given away (same client, home, code and type). Both go through the rule
// engine first (shift-guard.server.ts, no checks of our own), the change to
// their shift is recorded like a board edit (shift-change.server.ts, so they
// are told), and the open shift is offered to everyone qualified
// (offer.server.ts), then runs through Open shifts and escalation like any
// other. Runs as the calling user; give-away.functions.ts checks access first.
import type { Span } from "./give-away.ts";
import { offerShifts, type OfferShift } from "./offer.server.ts";
import type { SwapShift } from "./requests.server.ts";
import { snapshotOf } from "./shift-change.ts";
import { recordShiftChange, SNAPSHOT_COLUMNS } from "./shift-change.server.ts";
import { guardShiftRows, SHIFT_COLUMNS } from "./shift-guard.server.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

export const GIVE_AWAY_NOTE = "Given away by the team member on it";

async function updateShift(db: Db, orgId: string, id: string, patch: Record<string, unknown>) {
  const { data, error } = await db
    .from("scheduled_shifts")
    .update(patch)
    .eq("id", id)
    .eq("organization_id", orgId)
    .select(SNAPSHOT_COLUMNS);
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("That shift wasn't changed: you can't edit it.");
  return data[0];
}

/** Makes the given part open. Returns the rule warnings and how many people it was offered to. */
export async function splitGiveAway(
  db: Db,
  orgId: string,
  userId: string,
  shift: SwapShift,
  split: { kept: Span; given: Span } | null,
): Promise<{ warnings: string[]; offered: number }> {
  const open = { staff_id: null, status: "open" };
  if (!split) {
    const warnings = await guardShiftRows(db, orgId, [{ ...shift, ...open }]);
    const after = await updateShift(db, orgId, shift.id, { ...open, pattern_line_id: null });
    await recordShiftChange(db, orgId, userId, shift.id, snapshotOf(shift), after);
    const r = await offerShifts(db, orgId, [{ ...shift, ...open, open_spots: 1 }]);
    return { warnings, offered: r.people };
  }
  const part = {
    staff_id: null,
    client_id: shift.client_id,
    team_id: shift.team_id ?? null,
    service_code: shift.service_code,
    shift_type: shift.shift_type ?? "hourly",
    parent_shift_id: shift.parent_shift_id ?? null,
    starts_at: split.given.starts_at,
    ends_at: split.given.ends_at,
    status: "open",
  };
  const warnings = await guardShiftRows(db, orgId, [{ ...shift, ...split.kept }, part]);
  const after = await updateShift(db, orgId, shift.id, { ...split.kept, pattern_line_id: null });
  await recordShiftChange(db, orgId, userId, shift.id, snapshotOf(shift), after);
  const { data: inserted, error } = await db
    .from("scheduled_shifts")
    .insert({
      ...part,
      organization_id: orgId,
      published: true,
      open_spots: 1,
      notes: GIVE_AWAY_NOTE,
      created_by: userId,
    })
    .select(`${SHIFT_COLUMNS}, open_spots`);
  if (error) throw new Error(error.message);
  const r = await offerShifts(db, orgId, (inserted ?? []) as OfferShift[]);
  return { warnings, offered: r.people };
}
