// The home-shift page's reads and its one guard (B14). loadHomeShift: the
// caller's own home shift (team set, no client), their punch on it, the
// home's residents (clients.team_id = the shift's home, not discharged) with
// their active plan goals and any absence on the shift's day, the caller's
// entries on the shift (daily_logs) and the agency note minimum. Residents,
// goals and absences are read with the service role after the shift is
// confirmed to be the caller's: staff can't read clients directly (B13).
// requireOpenHomePunch: every note write and clock-out checks the caller is
// clocked in to this shift. Called by home-shift.functions.ts and
// home-notes.functions.ts. loadOverrideAsks: Needs you's "Notes short ·
// override asked" rows (needs.server.ts, the caller's RLS).
import { loadNoteMinWords } from "../note-minimum.ts";
import { DISCHARGED_STATUSES } from "../clients/list/list.ts";
import { isHomeShift, type HomeEntry } from "./home-notes.ts";
import { isStaleOpenPunch } from "./open-punch.ts";
import { notesOverrides, type NotesOverride } from "./punch-history.ts";
import { SHIFT_COLUMNS, type ShiftRowIn } from "./shift-guard.server.ts";
import { dayKey } from "./time.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

export type HomeShiftRow = ShiftRowIn & {
  id: string;
  team_id: string | null;
  client_id: string | null;
  staff_id: string | null;
  status: string;
  published: boolean;
};

export type HomePunch = {
  id: string;
  clock_in_timestamp: string;
  clock_out_timestamp: string | null;
  edit_audit_history_log: unknown;
};

export type HomeResident = {
  id: string;
  /** "Riley H." */
  name: string;
  goals: { id: string; text: string }[];
  /** An absence covering the shift's day (client_absences), else null. */
  absence: { id: string; notes: string | null; oneDay: boolean } | null;
};

export type HomeShiftView = {
  shift: {
    id: string;
    team_id: string;
    service_code: string | null;
    starts_at: string;
    ends_at: string;
    home_name: string;
  };
  punch: Omit<HomePunch, "edit_audit_history_log"> | null;
  residents: HomeResident[];
  entries: HomeEntry[];
  minWords: number;
  overrides: Record<string, NotesOverride>;
};

const must = <T>(r: { data: T | null; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
};

export const ENTRY_COLUMNS =
  "id, client_id, entry_kind, goal_id, group_id, narrative, status, denial_reason, log_date";
const PUNCH_COLUMNS = "id, clock_in_timestamp, clock_out_timestamp, edit_audit_history_log";

/** The caller's own home shift, or an error that says why not. */
export async function myHomeShift(db: Db, orgId: string, userId: string, shiftId: string) {
  const shift = must<HomeShiftRow | null>(
    await db
      .from("scheduled_shifts")
      .select(`${SHIFT_COLUMNS}, published`)
      .eq("organization_id", orgId)
      .eq("id", shiftId)
      .maybeSingle(),
  );
  if (!shift || shift.staff_id !== userId) throw new Error("This isn't one of your shifts.");
  if (!isHomeShift(shift)) throw new Error("This shift is with a client. Open it from their page.");
  return shift as HomeShiftRow & { team_id: string };
}

/** The caller's latest punch on this shift. */
export async function myHomePunch(
  db: Db,
  userId: string,
  shiftId: string,
): Promise<HomePunch | null> {
  const rows = must<HomePunch[]>(
    await db
      .from("evv_timesheets")
      .select(PUNCH_COLUMNS)
      .eq("staff_id", userId)
      .eq("scheduled_shift_id", shiftId)
      .eq("shift_entry_type", "Home_Shift")
      .order("clock_in_timestamp", { ascending: false })
      .limit(1),
  );
  return rows[0] ?? null;
}

/** Any open punch of the caller's that is still current (an old forgotten one is fixed separately). */
export async function hasCurrentOpenPunch(db: Db, userId: string, now: Date): Promise<boolean> {
  const rows = must<{ clock_in_timestamp: string }[]>(
    await db
      .from("evv_timesheets")
      .select("clock_in_timestamp")
      .eq("staff_id", userId)
      .is("clock_out_timestamp", null),
  );
  return rows.some((r) => !isStaleOpenPunch(r.clock_in_timestamp, now));
}

/** The shift and its open punch; notes and clock-out need both. */
export async function requireOpenHomePunch(db: Db, orgId: string, userId: string, shiftId: string) {
  const shift = await myHomeShift(db, orgId, userId, shiftId);
  const punch = await myHomePunch(db, userId, shiftId);
  if (!punch) throw new Error("Clock in to this shift first.");
  if (punch.clock_out_timestamp)
    throw new Error("You've clocked out of this shift. Your notes were sent.");
  return { shift, punch };
}

const shortName = (c: { first_name: string | null; last_name: string | null }) =>
  [c.first_name?.trim(), c.last_name?.trim() ? `${c.last_name.trim()[0]}.` : ""]
    .filter(Boolean)
    .join(" ") || "Resident";

/** The home's residents on the shift's day, with goals and absences (service role). */
export async function loadResidents(admin: Db, orgId: string, teamId: string, day: string) {
  const clients = must<{ id: string; first_name: string | null; last_name: string | null }[]>(
    await admin
      .from("clients")
      .select("id, first_name, last_name")
      .eq("organization_id", orgId)
      .eq("team_id", teamId)
      .is("deleted_at", null)
      .or(`account_status.is.null,account_status.not.in.(${DISCHARGED_STATUSES.join(",")})`)
      .order("first_name"),
  );
  const ids = clients.map((c) => c.id);
  if (!ids.length) return [] as HomeResident[];
  const [goals, absences] = await Promise.all([
    admin
      .from("client_goals")
      .select("id, client_id, goal_text, sort")
      .eq("organization_id", orgId)
      .eq("status", "active")
      .eq("kind", "goal")
      .in("client_id", ids)
      .order("sort"),
    admin
      .from("client_absences")
      .select("id, client_id, from_date, to_date, notes")
      .eq("organization_id", orgId)
      .is("archived_at", null)
      .in("client_id", ids)
      .lte("from_date", day)
      .or(`to_date.is.null,to_date.gte.${day}`),
  ]);
  const g = must<{ id: string; client_id: string; goal_text: string }[]>(goals);
  const a = must<
    {
      id: string;
      client_id: string;
      from_date: string;
      to_date: string | null;
      notes: string | null;
    }[]
  >(absences);
  return clients.map((c) => {
    const ab = a.find((x) => x.client_id === c.id);
    return {
      id: c.id,
      name: shortName(c),
      goals: g.filter((x) => x.client_id === c.id).map((x) => ({ id: x.id, text: x.goal_text })),
      absence: ab
        ? { id: ab.id, notes: ab.notes, oneDay: ab.from_date === day && ab.to_date === day }
        : null,
    };
  });
}

/** The caller's entries on this shift. */
export async function myEntries(db: Db, userId: string, shiftId: string): Promise<HomeEntry[]> {
  return must<HomeEntry[]>(
    await db
      .from("daily_logs")
      .select(ENTRY_COLUMNS)
      .eq("user_id", userId)
      .eq("scheduled_shift_id", shiftId)
      .not("entry_kind", "is", null)
      .order("created_at"),
  );
}

export async function loadHomeShift(
  db: Db,
  admin: Db,
  orgId: string,
  userId: string,
  shiftId: string,
): Promise<HomeShiftView> {
  const shift = await myHomeShift(db, orgId, userId, shiftId);
  const day = dayKey(shift.starts_at);
  const [team, punch, residents, entries, minWords] = await Promise.all([
    db.from("teams").select("team_name").eq("id", shift.team_id).maybeSingle(),
    myHomePunch(db, userId, shiftId),
    loadResidents(admin, orgId, shift.team_id, day),
    myEntries(db, userId, shiftId),
    loadNoteMinWords(db, orgId),
  ]);
  const { edit_audit_history_log: log, ...punchRest } = punch ?? { edit_audit_history_log: [] };
  return {
    shift: {
      id: shift.id,
      team_id: shift.team_id,
      service_code: shift.service_code ?? null,
      starts_at: shift.starts_at,
      ends_at: shift.ends_at,
      home_name: must<{ team_name: string } | null>(team)?.team_name ?? "Home",
    },
    punch: punch ? (punchRest as HomeShiftView["punch"]) : null,
    residents,
    entries,
    minWords,
    overrides: Object.fromEntries(notesOverrides(log)),
  };
}

/** Home-shift punches whose history has a notes override ask, with the shift's home. */
export async function loadOverrideAsks(db: Db, orgId: string) {
  const punches = must<
    {
      id: string;
      staff_id: string;
      clock_in_timestamp: string;
      scheduled_shift_id: string | null;
      edit_audit_history_log: unknown;
    }[]
  >(
    await db
      .from("evv_timesheets")
      .select("id, staff_id, clock_in_timestamp, scheduled_shift_id, edit_audit_history_log")
      .eq("organization_id", orgId)
      .eq("shift_entry_type", "Home_Shift")
      .contains("edit_audit_history_log", [{ kind: "notes_override_asked" }]),
  );
  const ids = [
    ...new Set(punches.map((p) => p.scheduled_shift_id).filter((x): x is string => !!x)),
  ];
  const shifts = ids.length
    ? must<{ id: string; team_id: string | null }[]>(
        await db.from("scheduled_shifts").select("id, team_id").in("id", ids),
      )
    : [];
  return punches.map((p) => ({
    ...p,
    team_id: shifts.find((s) => s.id === p.scheduled_shift_id)?.team_id ?? null,
  }));
}
