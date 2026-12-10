// Server helpers for the team member's requests (B13): who to tell, and the
// facts a team member's own login can't read. Leads are the homes' leads
// (teams.manager_id; host homes have none for scheduling, needs-approvers.ts):
// the home of a shift, or every home where the person supports a client
// (staff_assignments → clients.team_id). With no lead, the note goes to the
// office (recipient_role admin), who see every notification anyway. Lookups
// use the service role passed in; notifications are written with the caller's
// login. Called by phone-requests.functions.ts, give-swap.functions.ts and
// availability.functions.ts. Texts never name a client.
import { homeKind } from "../homes/home-kind.ts";
import { notify } from "./notify.ts";
import { rows } from "./rule-staff-facts.server.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

export type LeadNote = {
  type: string;
  title: string;
  body: string;
  link_to: string;
  related_id?: string;
  related_type: string;
};

/** The leads of these homes, leaving out `exclude` (the person asking). */
async function leadsOf(admin: Db, orgId: string, homeIds: string[], exclude: string) {
  if (!homeIds.length) return [];
  const teams = await rows<{ manager_id: string | null; team_type: string | null }>(
    admin
      .from("teams")
      .select("manager_id, team_type")
      .eq("organization_id", orgId)
      .in("id", homeIds),
  );
  return [
    ...new Set(
      teams
        .filter((t) => homeKind(t.team_type) !== "host_home")
        .map((t) => t.manager_id)
        .filter((id): id is string => !!id && id !== exclude),
    ),
  ];
}

/** The home of a shift: its own, else its client's. */
export async function homeOfShift(
  admin: Db,
  shift: { team_id?: string | null; client_id: string | null },
): Promise<string | null> {
  if (shift.team_id) return shift.team_id;
  if (!shift.client_id) return null;
  const { data } = await admin
    .from("clients")
    .select("team_id")
    .eq("id", shift.client_id)
    .maybeSingle();
  return (data as { team_id: string | null } | null)?.team_id ?? null;
}

/** Every home where the person supports a client. */
export async function homesOfStaff(admin: Db, orgId: string, staffId: string): Promise<string[]> {
  const assigned = await rows<{ client_id: string }>(
    admin
      .from("staff_assignments")
      .select("client_id")
      .eq("organization_id", orgId)
      .eq("staff_id", staffId),
  );
  const ids = [...new Set(assigned.map((a) => a.client_id))];
  if (!ids.length) return [];
  const clients = await rows<{ team_id: string | null }>(
    admin.from("clients").select("team_id").in("id", ids),
  );
  return [...new Set(clients.map((c) => c.team_id).filter((x): x is string => !!x))];
}

/** Tells the leads of these homes, or the office when there is none. */
export async function tellLeads(
  db: Db,
  admin: Db,
  orgId: string,
  homeIds: string[],
  from: string,
  note: LeadNote,
): Promise<void> {
  const leads = await leadsOf(admin, orgId, homeIds, from);
  const base = { organization_id: orgId, recipient_role: "admin", urgency: "normal", ...note };
  await notify(db, leads.length ? leads.map((id) => ({ ...base, recipient_user_id: id })) : [base]);
}

const firstOf = (p: { first_name: string | null; full_name: string | null }) =>
  (p.first_name ?? "").trim() || (p.full_name ?? "").trim().split(/\s+/)[0] || "";

/** First names by id (coworkers' names on the phone are first names only). */
export async function firstNames(admin: Db, ids: string[]): Promise<Record<string, string>> {
  if (!ids.length) return {};
  const people = await rows<{ id: string; first_name: string | null; full_name: string | null }>(
    admin.from("profiles").select("id, first_name, full_name").in("id", ids),
  );
  return Object.fromEntries(people.map((p) => [p.id, firstOf(p)]));
}
