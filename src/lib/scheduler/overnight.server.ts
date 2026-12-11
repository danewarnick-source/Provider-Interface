// The host-home overnight (Dane, Dec 11, Q2/Q3): "[Name] stayed here
// overnight" marks that day Present in hhs_monthly_attendance with the
// person's own signee_user_id and initials (they affirmed it), and is the only
// writer of that Present mark besides the Attendance tab. Never over an Away
// row (overnightAction). Who may confirm: the host (the lead of the client's
// host home), staff assigned to the client, or agency staff on a host-away
// coverage shift at that home that day. Service role after that check.
// Called by hhs.functions.ts (saveDailyRecord) and overnight.functions.ts.
import { initialsFor } from "../medications/mar-month.ts";
import { homeKind } from "../homes/home-kind.ts";
import { COVERAGE_NOTE } from "./host-away.ts";
import { overnightAction } from "./overnight.ts";
import { staffNameMap } from "./staff-lookup.ts";
import { toLocalRange } from "./time.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

export type OvernightAsk = { orgId: string; clientId: string; date: string; userId: string };

const must = <T>(r: { data: T | null; error: { message: string } | null }): T | null => {
  if (r.error) throw new Error(r.error.message);
  return r.data;
};

/** Throws unless the caller is the host, assigned to the client, or covering the home that day. */
export async function requireOvernightConfirmer(admin: Db, a: OvernightAsk) {
  const client = must<{ team_id: string | null }>(
    await admin
      .from("clients")
      .select("team_id")
      .eq("organization_id", a.orgId)
      .eq("id", a.clientId)
      .maybeSingle(),
  );
  const home = client?.team_id
    ? must<{ id: string; team_type: string | null; manager_id: string | null }>(
        await admin
          .from("teams")
          .select("id, team_type, manager_id")
          .eq("id", client.team_id)
          .maybeSingle(),
      )
    : null;
  if (!home || homeKind(home.team_type) !== "host_home")
    throw new Error("Overnights are confirmed only for people who live in a host home.");
  if (home.manager_id === a.userId) return;
  const { startIso, endExclusiveIso } = toLocalRange(a.date);
  const [assigned, covering] = await Promise.all([
    admin
      .from("staff_assignments")
      .select("id")
      .eq("organization_id", a.orgId)
      .eq("client_id", a.clientId)
      .eq("staff_id", a.userId)
      .limit(1),
    admin
      .from("scheduled_shifts")
      .select("id")
      .eq("organization_id", a.orgId)
      .eq("team_id", home.id)
      .eq("staff_id", a.userId)
      .neq("status", "cancelled")
      .like("notes", `${COVERAGE_NOTE}%`)
      .gte("starts_at", startIso)
      .lt("starts_at", endExclusiveIso)
      .limit(1),
  ]);
  if ((must<unknown[]>(assigned) ?? []).length || (must<unknown[]>(covering) ?? []).length) return;
  throw new Error("Only the host or staff covering the home that day can confirm the overnight.");
}

/** The day's attendance row, and the refusal when it's Away. */
export async function overnightPlan(admin: Db, a: OvernightAsk) {
  const row = must<{ presence_status: string }>(
    await admin
      .from("hhs_monthly_attendance")
      .select("presence_status")
      .eq("organization_id", a.orgId)
      .eq("client_id", a.clientId)
      .eq("record_date", a.date)
      .maybeSingle(),
  );
  const action = overnightAction(row);
  if (typeof action === "object") throw new Error(action.error);
  return action;
}

/** Marks the night stayed (Present), signed by the caller. */
export async function markOvernight(admin: Db, a: OvernightAsk) {
  if ((await overnightPlan(admin, a)) === "keep") return;
  const name = (await staffNameMap(admin, [a.userId])).get(a.userId) ?? "";
  const { error } = await admin.from("hhs_monthly_attendance").insert({
    organization_id: a.orgId,
    client_id: a.clientId,
    record_date: a.date,
    presence_status: "Present",
    staff_initials_signature: initialsFor(name),
    attestation_accepted: true,
    provider_id: a.userId,
    signee_user_id: a.userId,
    electronic_signature_timestamp: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}
