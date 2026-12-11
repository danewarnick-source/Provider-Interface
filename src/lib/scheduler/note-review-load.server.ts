// Reads for Review notes and the daily note (B16 + B17). loadDayNotes: for
// the homes the viewer reviews (note-review-viewer.server.ts visibleHomes),
// one note per resident, day and code
// (RHS at a group home, HHS at a host home, from the active 1056 codes) with
// its entries, review row, absence, overnight, host-away kind, day-open
// state, contract check and status (note-review.ts). Everything is read with
// the service role, and only AFTER the caller's homes are worked out:
// daily_logs RLS uses is_org_admin_or_manager, which leaves out scoped
// managers. Called by note-review.functions.ts and note-draft.functions.ts.
import { authorizationCovers } from "../clients/services/codes.ts";
import { DISCHARGED_STATUSES } from "../clients/list/list.ts";
import { homeKind } from "../homes/home-kind.ts";
import {
  contractChecks,
  hhsDayKind,
  isDayOpen,
  liveEntries,
  noteEntries,
  noteStatus,
  type Check,
  type HhsDayKind,
  type HostTimeOff,
  type NoteCode,
  type NoteEntry,
  type NoteStatus,
} from "./note-review.ts";
import { staffNameMap } from "./staff-lookup.ts";
import { toLocalRange } from "./time.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

export type ReviewHome = {
  id: string;
  team_name: string;
  team_type: string;
  manager_id: string | null;
};

export type ReviewRow = {
  id: string;
  summary: string | null;
  summary_by: string | null;
  summary_at: string | null;
  draft_text: string | null;
  drafted_at: string | null;
  approved_by: string | null;
  approved_at: string | null;
  amendments: unknown;
};

export type DayNote = {
  client: { id: string; firstName: string; name: string };
  home: ReviewHome;
  code: NoteCode;
  date: string;
  dayKind: HhsDayKind;
  entries: NoteEntry[];
  review: ReviewRow | null;
  absence: { reason: string } | null;
  overnight: boolean;
  dayOpen: boolean;
  checks: Check[];
  status: NoteStatus;
  staffNames: Map<string, string>;
};

export const ENTRY_SELECT =
  "id, client_id, user_id, entry_kind, group_id, goal_id, narrative, status, denial_reason, denied_by, original_text, created_at";
const REVIEW_SELECT =
  "id, client_id, service_code, summary, summary_by, summary_at, draft_text, drafted_at, approved_by, approved_at, amendments";

const must = <T>(r: { data: T | null; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message);
  return (r.data ?? []) as T;
};

const ABSENCE_LABEL: Record<string, string> = {
  hospital: "Hospital",
  vacation: "Vacation",
  other: "Other",
};

/** One note per resident and code at these homes on `date` (optionally one client). */
export async function loadDayNotes(
  admin: Db,
  orgId: string,
  homes: readonly ReviewHome[],
  date: string,
  today: string,
  clientId?: string,
): Promise<DayNote[]> {
  if (!homes.length) return [];
  let cq = admin
    .from("clients")
    .select("id, first_name, last_name, team_id")
    .eq("organization_id", orgId)
    .in(
      "team_id",
      homes.map((h) => h.id),
    )
    .is("deleted_at", null)
    .or(`account_status.is.null,account_status.not.in.(${DISCHARGED_STATUSES.join(",")})`)
    .order("first_name");
  if (clientId) cq = cq.eq("id", clientId);
  const clients = must<
    { id: string; first_name: string | null; last_name: string | null; team_id: string }[]
  >(await cq);
  const ids = clients.map((c) => c.id);
  if (!ids.length) return [];
  const hostIds = homes
    .filter((h) => homeKind(h.team_type) === "host_home" && h.manager_id)
    .map((h) => h.manager_id!);
  const rhsHomes = homes.filter((h) => homeKind(h.team_type) === "rhs_home").map((h) => h.id);
  const { startIso, endExclusiveIso } = toLocalRange(date);
  const [codes, logs, reviews, absences, attendance, timeOff, shifts] = await Promise.all([
    admin
      .from("client_billing_codes")
      .select("client_id, service_code, service_start_date, service_end_date")
      .in("client_id", ids),
    admin
      .from("daily_logs")
      .select(ENTRY_SELECT)
      .eq("organization_id", orgId)
      .in("client_id", ids)
      .eq("log_date", date)
      .order("created_at"),
    admin
      .from("daily_note_reviews")
      .select(REVIEW_SELECT)
      .eq("organization_id", orgId)
      .in("client_id", ids)
      .eq("note_date", date),
    admin
      .from("client_absences")
      .select("client_id, reason, notes")
      .eq("organization_id", orgId)
      .is("archived_at", null)
      .in("client_id", ids)
      .lte("from_date", date)
      .or(`to_date.is.null,to_date.gte.${date}`),
    admin
      .from("hhs_monthly_attendance")
      .select("client_id, presence_status, away_reason, away_category")
      .eq("organization_id", orgId)
      .in("client_id", ids)
      .eq("record_date", date),
    hostIds.length
      ? admin
          .from("time_off_requests")
          .select("staff_id, start_date, end_date, status, coverage")
          .eq("organization_id", orgId)
          .eq("status", "approved")
          .in("staff_id", hostIds)
          .lte("start_date", date)
          .gte("end_date", date)
      : { data: [], error: null },
    rhsHomes.length && date === today
      ? admin
          .from("scheduled_shifts")
          .select("id, team_id")
          .eq("organization_id", orgId)
          .in("team_id", rhsHomes)
          .is("client_id", null)
          .eq("published", true)
          .neq("status", "cancelled")
          .gte("starts_at", startIso)
          .lt("starts_at", endExclusiveIso)
      : { data: [], error: null },
  ]);
  const shiftRows = must<{ id: string; team_id: string }[]>(shifts);
  const outIds = new Set(
    shiftRows.length
      ? must<{ scheduled_shift_id: string }[]>(
          await admin
            .from("evv_timesheets")
            .select("scheduled_shift_id")
            .eq("shift_entry_type", "Home_Shift")
            .in(
              "scheduled_shift_id",
              shiftRows.map((s) => s.id),
            )
            .not("clock_out_timestamp", "is", null),
        ).map((p) => p.scheduled_shift_id)
      : [],
  );
  const codeRows = must<
    {
      client_id: string;
      service_code: string | null;
      service_start_date: string | null;
      service_end_date: string | null;
    }[]
  >(codes);
  const logRows = must<(NoteEntry & { client_id: string })[]>(logs);
  const reviewRows = must<(ReviewRow & { client_id: string; service_code: string })[]>(reviews);
  const absenceRows = must<{ client_id: string; reason: string; notes: string | null }[]>(absences);
  const attRows = must<
    {
      client_id: string;
      presence_status: string;
      away_reason: string | null;
      away_category: string | null;
    }[]
  >(attendance);
  const offRows = must<HostTimeOff[]>(timeOff);
  const staffNames = await staffNameMap(admin, [...new Set(logRows.map((l) => l.user_id))]);
  const homesById = new Map(homes.map((h) => [h.id, h]));

  const out: DayNote[] = [];
  for (const c of clients) {
    const home = homesById.get(c.team_id)!;
    const code: NoteCode = homeKind(home.team_type) === "rhs_home" ? "RHS" : "HHS";
    const hasCode = codeRows.some(
      (r) =>
        r.client_id === c.id &&
        (r.service_code ?? "").trim().toUpperCase() === code &&
        (!r.service_start_date || r.service_start_date.slice(0, 10) <= date) &&
        authorizationCovers(r.service_end_date, date),
    );
    if (!hasCode) continue;
    const dayKind = code === "HHS" ? hhsDayKind(home.manager_id, offRows, date) : "home";
    const entries = noteEntries(
      code,
      dayKind,
      logRows.filter((l) => l.client_id === c.id),
    );
    const review = reviewRows.find((r) => r.client_id === c.id && r.service_code === code) ?? null;
    const att = attRows.find((a) => a.client_id === c.id);
    const ab = absenceRows.find((a) => a.client_id === c.id);
    const absence =
      code === "HHS" && att?.presence_status === "Away"
        ? {
            reason: [att.away_category, att.away_reason].filter(Boolean).join(" · ") || "",
          }
        : ab
          ? {
              reason: [ABSENCE_LABEL[ab.reason] ?? ab.reason, ab.notes?.trim()]
                .filter(Boolean)
                .join(" · "),
            }
          : null;
    const overnight = att?.presence_status === "Present";
    const homeShifts = shiftRows
      .filter((s) => s.team_id === home.id)
      .map((s) => ({ clockedOut: outIds.has(s.id) }));
    const dayOpen = isDayOpen(code, date, today, homeShifts);
    const firstName = c.first_name?.trim() || "Client";
    const name = [firstName, c.last_name?.trim() ? `${c.last_name.trim()[0]}.` : ""]
      .filter(Boolean)
      .join(" ");
    const checks = contractChecks({
      code,
      date,
      clientName: name,
      entries,
      staffNames,
      summary: review?.summary ?? null,
      overnight,
      absence,
    });
    const status = noteStatus({
      approved: !!review?.approved_at,
      dayKind,
      absent: !!absence,
      dayOpen,
      entries,
      checks,
    });
    out.push({
      client: { id: c.id, firstName, name },
      home,
      code,
      date,
      dayKind,
      entries,
      review,
      absence,
      overnight,
      dayOpen,
      checks,
      status,
      staffNames,
    });
  }
  return out;
}

/** The ids of the entries that count (not sent back). */
export const liveIds = (n: Pick<DayNote, "entries">) => liveEntries(n.entries).map((e) => e.id);
