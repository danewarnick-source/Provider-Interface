// The host-home overnight rule (Dane, Dec 11, Q2), pure: "stayed here
// overnight" marks the day Present only when nothing is there. Used by
// overnight.server.ts.

export const OVERNIGHT_AWAY_REFUSAL =
  "This day is marked Away in Attendance. If they stayed here overnight, change that day in Attendance first.";

/**
 * "Stayed here overnight" marks the day Present only when nothing is there:
 * an Away row is never overwritten silently, and Present stays as it is.
 */
export function overnightAction(
  existing: { presence_status: string } | null,
): "insert" | "keep" | { error: string } {
  if (!existing) return "insert";
  if (existing.presence_status === "Present") return "keep";
  return { error: OVERNIGHT_AWAY_REFUSAL };
}
