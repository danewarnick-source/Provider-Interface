// Which open shifts a team member may take, for My Schedule › Open shifts
// (B12): each shift is evaluated with them on it by the rule engine
// (rules.ts, facts from rule-context.server.ts) and kept when Find staff would
// rate them "Good fit" or "Check" (rank-staff.ts isQualified), the same bar an
// offer uses (offer.server.ts). Missing cards or a missing driver file count
// as not qualified. Adds no rules. Runs as the caller, like claimOpenShift.
import { evaluateShift } from "./rules.ts";
import { loadRuleContext, toRuleShift, type ShiftRowIn } from "./rule-context.server.ts";
import { fitLevel, isQualified } from "./rank-staff.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

export async function shiftsThatFit<R extends ShiftRowIn & { id: string }>(
  db: Db,
  orgId: string,
  staffId: string,
  open: readonly R[],
): Promise<R[]> {
  if (!open.length) return [];
  const proposed = open.map((r) => toRuleShift({ ...r, staff_id: staffId, status: "draft" }, r.id));
  const ctx = await loadRuleContext(db, orgId, proposed);
  if (!ctx.staff[staffId]) return [];
  return open.filter((_, i) => isQualified({ level: fitLevel(evaluateShift(proposed[i]!, ctx)) }));
}
