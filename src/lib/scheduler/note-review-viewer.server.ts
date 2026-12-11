// Who is reviewing notes, and the one note they asked for (B16 + B17).
// visibleHomes: owners and agency-wide members review every RHS and host
// home; "assigned" members the homes in their access_assignments; everyone
// else none (a home's lead or host is not enough on its own).
// reviewer: Documentation view (or edit) on the caller's own login, then the
// homes they review and the service-role client used for every
// read and write after that. oneNote: that client's note on that day, only
// when the client lives at one of those homes. Called by
// note-review.functions.ts, note-edit.functions.ts and note-draft.functions.ts.
import { requireCategory } from "../access/require.ts";
import type { MemberAccess } from "../access/member.ts";
import { loadDayNotes, type DayNote, type ReviewHome } from "./note-review-load.server.ts";
import { staffNameMap } from "./staff-lookup.ts";
import { dayKey } from "./time.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

const must = <T>(r: { data: T | null; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message);
  return (r.data ?? []) as T;
};

const REVIEWED_KINDS = ["rhs_home", "host_home"];

/** The RHS and host homes this viewer reviews. */
export async function visibleHomes(
  admin: Db,
  orgId: string,
  userId: string,
  access: Pick<MemberAccess, "level" | "scope">,
): Promise<ReviewHome[]> {
  let q = admin
    .from("teams")
    .select("id, team_name, team_type, manager_id")
    .eq("organization_id", orgId)
    .eq("active", true)
    .in("team_type", REVIEWED_KINDS)
    .order("team_name");
  if (access.level !== "owner" && access.scope !== "agency") {
    if (access.scope !== "assigned") return [];
    const rows = must<{ target_id: string }[]>(
      await admin
        .from("access_assignments")
        .select("target_id")
        .eq("organization_id", orgId)
        .eq("user_id", userId)
        .eq("kind", "home"),
    );
    if (!rows.length) return [];
    q = q.in(
      "id",
      rows.map((r) => r.target_id),
    );
  }
  return must<ReviewHome[]>(await q);
}

export async function reviewer(
  context: { supabase?: unknown; userId?: string | null },
  orgId: string,
  min: "view" | "edit",
) {
  const { supabase, userId } = context as { supabase: Db; userId: string | null };
  if (!supabase || !userId) throw new Error("Sign in again to review notes.");
  const access = await requireCategory(supabase, userId, orgId, "documentation", min).catch(() => {
    throw new Error(
      min === "edit"
        ? "You need Documentation edit access to change notes."
        : "You need Documentation access to review notes.",
    );
  });
  const admin = (await import("@/integrations/supabase/client.server")).supabaseAdmin as Db;
  const homes = await visibleHomes(admin, orgId, userId, access);
  return { admin, userId, access, homes, today: dayKey(new Date()) };
}

export type Reviewer = Awaited<ReturnType<typeof reviewer>>;

/** A day that has started (today or earlier). */
export function checkDay(date: string, today: string) {
  if (date > today) throw new Error("That day hasn't started yet.");
}

export async function oneNote(
  r: Reviewer,
  orgId: string,
  clientId: string,
  date: string,
  code?: string | null,
): Promise<DayNote> {
  checkDay(date, r.today);
  const notes = await loadDayNotes(r.admin, orgId, r.homes, date, r.today, clientId);
  const note = notes.find((n) => !code || n.code === code);
  if (!note)
    throw new Error(
      "This note isn't at one of your homes, or the client has no RHS or HHS code that day.",
    );
  return note;
}

export async function viewerName(r: Reviewer): Promise<string> {
  return (await staffNameMap(r.admin, [r.userId])).get(r.userId) ?? "Lead";
}
