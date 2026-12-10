// Host away on the server (B7b): load a host home's host, residents and away
// periods, and add coverage shifts for a period. Coverage shifts are planned
// by host-away.ts (two open HHS home shifts a day), checked by the rule engine
// (shift-guard.server.ts, no checks of our own), inserted open and offered to
// everyone qualified (offer.server.ts, the same offer as the board's Offer).
// Also loads the coverage shifts Needs you reads. Runs as the calling user
// (RLS applies); host-away.functions.ts checks scheduling access first.
import {
  awayDays,
  COVERAGE_NOTE,
  isCoverageShift,
  planCoverageShifts,
  type AwayShift,
} from "./host-away.ts";
import { guardShiftRows, SHIFT_COLUMNS } from "./shift-guard.server.ts";
import { offerShifts, type OfferShift } from "./offer.server.ts";
import { rows } from "./rule-staff-facts.server.ts";
import { addDaysKey, dayKey, parseLocalDate } from "./time.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

export type HostAwayPeriod = {
  id: string;
  start_date: string;
  end_date: string;
  note: string | null;
  type: string;
  coverage: string | null;
};

export type HostHomeAway = {
  teamId: string;
  homeName: string;
  host: { id: string; name: string } | null;
  residents: string[];
  periods: HostAwayPeriod[];
};

const personName = (p: {
  full_name: string | null;
  first_name: string | null;
  last_name: string | null;
}) =>
  (p.full_name ?? "").trim() ||
  [p.first_name, p.last_name].filter(Boolean).join(" ").trim() ||
  "The host";

/** A host home (active, kind host_home) with its lead, or an error that says what's wrong. */
export async function loadHostHome(db: Db, orgId: string, teamId: string) {
  const { data: team, error } = await db
    .from("teams")
    .select("id, team_name, team_type, manager_id, active")
    .eq("organization_id", orgId)
    .eq("id", teamId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!team || team.team_type !== "host_home" || !team.active)
    throw new Error("That isn't an active host home. Reload the page and try again.");
  return team as { id: string; team_name: string; manager_id: string | null };
}

/** The dialog's facts: host, residents, and the host's time off from today on (approved). */
export async function loadHostAwayFacts(
  db: Db,
  orgId: string,
  teamId: string,
): Promise<HostHomeAway> {
  const team = await loadHostHome(db, orgId, teamId);
  const today = dayKey(new Date());
  const [residents, profile, periods] = await Promise.all([
    rows<{ first_name: string | null; last_name: string | null }>(
      db
        .from("clients")
        .select("first_name, last_name")
        .eq("organization_id", orgId)
        .eq("team_id", teamId)
        .is("deleted_at", null),
    ),
    team.manager_id
      ? db
          .from("profiles")
          .select("full_name, first_name, last_name")
          .eq("id", team.manager_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    team.manager_id
      ? rows<HostAwayPeriod>(
          db
            .from("time_off_requests")
            .select("id, start_date, end_date, note, type, coverage")
            .eq("organization_id", orgId)
            .eq("staff_id", team.manager_id)
            .eq("status", "approved")
            .gte("end_date", today)
            .order("start_date"),
        )
      : Promise.resolve([]),
  ]);
  return {
    teamId,
    homeName: team.team_name,
    host: team.manager_id
      ? { id: team.manager_id, name: profile.data ? personName(profile.data) : "The host" }
      : null,
    residents: residents.map((c) => [c.first_name, c.last_name].filter(Boolean).join(" ")),
    periods,
  };
}

/**
 * Adds the coverage shifts a host away period still needs: two per day from
 * today on, skipping days that already have a live coverage shift. Refuses
 * the lot when the rule engine blocks one. Marks the time off coverage =
 * 'shifts'. Returns how many shifts were added and how many people were asked.
 */
export async function addCoverageShifts(
  db: Db,
  orgId: string,
  userId: string,
  timeOffId: string,
  teamId: string,
): Promise<{ shifts: number; people: number }> {
  const team = await loadHostHome(db, orgId, teamId);
  const { data: t, error } = await db
    .from("time_off_requests")
    .select("id, staff_id, start_date, end_date, status")
    .eq("organization_id", orgId)
    .eq("id", timeOffId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!t || t.status !== "approved" || t.staff_id !== team.manager_id)
    throw new Error("That host away period changed. Reload the page and try again.");
  const { count } = await db
    .from("clients")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", orgId)
    .eq("team_id", teamId)
    .is("deleted_at", null);
  if (!count) throw new Error("No one lives at this home, so there's nothing to cover.");

  const today = dayKey(new Date());
  const existing = await rows<{ starts_at: string; status: string; notes: string | null }>(
    db
      .from("scheduled_shifts")
      .select("starts_at, status, notes")
      .eq("organization_id", orgId)
      .eq("team_id", teamId)
      .neq("status", "cancelled")
      .gte("starts_at", parseLocalDate(t.start_date).toISOString())
      .lt("starts_at", parseLocalDate(addDaysKey(t.end_date, 1)).toISOString()),
  );
  const covered = new Set(existing.filter(isCoverageShift).map((s) => dayKey(s.starts_at)));
  const days = awayDays(t).filter((d) => d >= today && !covered.has(d));
  if (!days.length) throw new Error("Every day left already has coverage shifts.");

  const planned = planCoverageShifts(days, team);
  await guardShiftRows(db, orgId, planned);
  const { data: inserted, error: iErr } = await db
    .from("scheduled_shifts")
    .insert(planned.map((r) => ({ ...r, organization_id: orgId, created_by: userId })))
    .select(`${SHIFT_COLUMNS}, open_spots`);
  if (iErr) throw new Error(iErr.message);
  const offered = await offerShifts(db, orgId, (inserted ?? []) as OfferShift[]);
  const { error: uErr } = await db
    .from("time_off_requests")
    .update({ coverage: "shifts" })
    .eq("organization_id", orgId)
    .eq("id", timeOffId);
  if (uErr) throw new Error(uErr.message);
  return { shifts: inserted?.length ?? 0, people: offered.people };
}

/** Coverage shifts at these host homes starting today or later (any status), for Needs you. */
export async function loadCoverageShifts(db: Db, orgId: string, teamIds: string[]) {
  if (!teamIds.length) return [];
  return rows<AwayShift>(
    db
      .from("scheduled_shifts")
      .select("id, team_id, staff_id, starts_at, status, notes")
      .eq("organization_id", orgId)
      .in("team_id", teamIds)
      .like("notes", `${COVERAGE_NOTE}%`)
      .gte("starts_at", parseLocalDate(dayKey(new Date())).toISOString()),
  );
}
