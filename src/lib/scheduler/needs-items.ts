// The Needs you row (B5): its kinds, tags, urgency and order. Pure. Rows are
// built by needs-list.ts and drawn by components/scheduler/needs/. Most urgent
// first: tier 0 (red: call-outs, late and missed clock-ins, coverage gaps at
// homes, host away, 1:1 not covered, expired cards, 1056 Act now), then tier 1 (open shifts, claims, swaps,
// give-aways, shifts left uncovered by time off, 1056 Watch), then tier 2 (time off,
// punch fixes, notes overrides asked at a home shift's clock-out (B14), cards
// expiring, overtime). Within a tier, the earliest first.
import type { EscalationView } from "./escalation-view.ts";
import type { Approval } from "./needs-approvers.ts";
import type { Gap } from "./coverage.ts";
import { addDaysKey, weekStartKey } from "./time.ts";

export type NeedKind =
  | "callout"
  | "late"
  | "missed"
  | "coverage_gap"
  | "host_away"
  | "one_to_one"
  | "open"
  | "claim"
  | "swap"
  | "give_away"
  | "timeoff"
  | "uncovered"
  | "punch_fix"
  | "notes_override"
  | "card_expired"
  | "card_expiring"
  | "auth"
  | "overtime";

export const NEED_TAG: Record<NeedKind, string> = {
  callout: "Call-out",
  late: "Late clock-in",
  missed: "Missed visit",
  coverage_gap: "Coverage gap",
  host_away: "Host away",
  one_to_one: "1:1 not covered",
  open: "Open shift",
  claim: "Claim",
  swap: "Swap",
  give_away: "Give-away",
  timeoff: "Time off",
  uncovered: "Uncovered after time off",
  punch_fix: "Punch fix",
  notes_override: "Notes short · override asked",
  card_expired: "Card expired",
  card_expiring: "Card expiring",
  auth: "1056",
  overtime: "Overtime",
};

export const NEED_KINDS = Object.keys(NEED_TAG) as NeedKind[];

export type NeedLevel = "crit" | "warn" | "info";

export type NeedItem = {
  key: string;
  kind: NeedKind;
  level: NeedLevel;
  tier: 0 | 1 | 2;
  /** When it happens (a shift's start); null sorts last in its tier. */
  at: string | null;
  /** Where and when. */
  title: string;
  /** Why it's here. */
  why: string;
  shiftId?: string;
  staffId?: string;
  /** The call-out, swap, give-away, time-off or timesheet row the action acts on (notes override: the punch). */
  refId?: string;
  /** Late / missed: the person's phone, when the viewer may see it. */
  phone?: string | null;
  /** Late / missed: when they were asked to fix their punch. Card: when reminded. */
  askedAt?: string | null;
  /** Give-away (B13): only part of the shift is given away (Split), else the whole shift. */
  part?: boolean;
  /** Claim, swap, give-away, time off, punch fix: may this viewer decide it? */
  approve?: Approval;
  /** Open shift / 1:1: people it was offered to (0 = not offered yet). */
  offered?: number;
  /** Card: Open in Evidence. */
  href?: string | null;
  /** Card: what it is, for the reminder. */
  cardLabel?: string;
  /** 1056: the client. */
  clientId?: string;
  /** Coverage gap: the short stretch (opens the gap dialog). */
  gap?: Gap;
  /**
   * Host away (B7b): the host home; whether days still need coverage shifts,
   * whether "They'll stay somewhere else" applies (no coverage set up yet), and
   * coverage shifts outside the away days to cancel. refId = the time off.
   */
  hostAway?: { teamId: string; addShifts: boolean; elsewhere: boolean; cancel: string[] };
  /** Call-out / open / 1:1: the escalation ladder (escalation-needs.server.ts). */
  escalation?: EscalationView & { canStart: boolean };
};

export function sortNeeds(items: NeedItem[]): NeedItem[] {
  return [...items].sort(
    (a, b) =>
      a.tier - b.tier ||
      (a.at && b.at ? a.at.localeCompare(b.at) : a.at ? -1 : b.at ? 1 : 0) ||
      a.key.localeCompare(b.key),
  );
}

const PLURAL: Partial<Record<NeedKind, string>> = {
  callout: "Call-outs",
  late: "Late clock-ins",
  missed: "Missed visits",
  coverage_gap: "Coverage gaps",
  open: "Open shifts",
  claim: "Claims",
  swap: "Swaps",
  give_away: "Give-aways",
  punch_fix: "Punch fixes",
  notes_override: "Notes overrides asked",
  card_expired: "Cards expired",
  card_expiring: "Cards expiring",
};

/** "2 call-outs · 1 claim", for the board banner. */
export function needsSummary(items: readonly NeedItem[]): string {
  const counts = new Map<NeedKind, number>();
  for (const i of items) counts.set(i.kind, (counts.get(i.kind) ?? 0) + 1);
  return [...counts]
    .map(([k, n]) => `${n} ${(n > 1 ? (PLURAL[k] ?? NEED_TAG[k]) : NEED_TAG[k]).toLowerCase()}`)
    .join(" · ");
}

export const isNeedKind = (v: unknown): v is NeedKind =>
  typeof v === "string" && (NEED_KINDS as string[]).includes(v);

/**
 * The days Needs you looks at: missed visits from the last 7 days through open
 * shifts to the end of next week. The page loads the board for the same days
 * so Find staff and Make it open work on every row.
 */
export function needsWindow(today: string): { from: string; until: string; week: string[] } {
  const weekStart = weekStartKey(today);
  return {
    from: addDaysKey(today, -7),
    until: addDaysKey(weekStart, 14),
    week: Array.from({ length: 7 }, (_, i) => addDaysKey(weekStart, i)),
  };
}
