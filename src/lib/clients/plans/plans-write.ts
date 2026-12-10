// Server-side plan writes shared by the plan server functions, the PCSP
// import and smart import. They take the caller's Supabase client;
// callers run assertCanManageClient (or an equivalent admin check) first.
// Nothing is deleted: replaced plans become 'past'.

import { parseLocalDate, todayYmd } from "../dates.ts";
import { assertRowsChanged } from "../writes.ts";
import { normalizeCodes, planStatusOn, type PlanSource, type PlanStatus } from "./plans.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Sb = { from: (table: string) => any };

/** Mark the client's current plan(s) 'past' so a new one can be current. */
async function retireCurrent(sb: Sb, clientId: string): Promise<void> {
  const { error } = await sb.from("client_plans").update({ status: "past" }).eq("client_id", clientId).eq("status", "current");
  if (error) throw new Error(error.message);
}

/** Create a plan (status from its dates; a new current plan retires the old one). Returns its id. */
export async function insertPlan(
  sb: Sb,
  a: { organizationId: string; clientId: string; userId?: string | null; source: PlanSource;
       start_date?: string | null; end_date?: string | null; activated_on?: string | null; meeting_date?: string | null;
       document_id?: string | null; label?: string | null },
): Promise<string> {
  const dates = { start_date: a.start_date ?? null, end_date: a.end_date ?? null };
  const status = planStatusOn({ ...dates, status: "current" }, todayYmd());
  if (status === "current") await retireCurrent(sb, a.clientId);
  const { data: rows, error } = await sb
    .from("client_plans")
    .insert({
      organization_id: a.organizationId, client_id: a.clientId, ...dates, status,
      activated_on: a.activated_on ?? null, meeting_date: a.meeting_date ?? null,
      source: a.source, created_by: a.userId ?? null,
      ...(a.document_id ? { document_id: a.document_id } : {}),
      ...(a.label ? { label: a.label } : {}),
    })
    .select("id");
  if (error) throw new Error(error.message);
  return (assertRowsChanged(rows as unknown[])[0] as { id: string }).id;
}

/** The current plan's id, creating an undated plan when the client has none. */
async function currentPlanId(sb: Sb, a: { organizationId: string; clientId: string; userId?: string | null; source: PlanSource }) {
  const { data, error } = await sb.from("client_plans").select("id").eq("client_id", a.clientId).eq("status", "current").maybeSingle();
  if (error) throw new Error(error.message);
  return (data as { id: string } | null)?.id ?? (await insertPlan(sb, a));
}

interface ImportedGoal {
  goal_text: string;
  support_text: string;
  details: string | null;
  our_codes: string[];
}

async function addGoals(
  sb: Sb,
  a: { organizationId: string; clientId: string; userId?: string | null; planId: string; goals: ImportedGoal[] },
): Promise<number> {
  const { count } = await sb.from("client_goals").select("id", { count: "exact", head: true }).eq("plan_id", a.planId);
  let sort = count ?? 0;
  let added = 0;
  for (const g of a.goals) {
    const goal_text = g.goal_text.trim();
    if (!goal_text) continue;
    const { data: rows, error } = await sb
      .from("client_goals")
      .insert({ organization_id: a.organizationId, client_id: a.clientId, plan_id: a.planId, goal_text, sort: sort++, created_by: a.userId ?? null })
      .select("id");
    if (error) throw new Error(error.message);
    const goalId = (assertRowsChanged(rows as unknown[])[0] as { id: string }).id;
    const { error: sErr } = await sb.from("client_goal_supports").insert({
      organization_id: a.organizationId, goal_id: goalId, support_text: g.support_text.trim(),
      details: g.details?.trim() || null, our_codes: normalizeCodes(g.our_codes),
    });
    if (sErr) throw new Error(sErr.message);
    added++;
  }
  return added;
}

/** Goal texts not already active on the plan (case/space-insensitive), first copy only. */
export function newGoalTexts(existing: readonly string[], incoming: readonly string[]): string[] {
  const key = (t: string) => t.trim().replace(/\s+/g, " ").toLowerCase();
  const seen = new Set(existing.map(key));
  const out: string[] = [];
  for (const t of incoming) {
    const k = key(t);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(t.trim());
  }
  return out;
}

/**
 * Smart import: add goal texts the current plan doesn't have yet, each with
 * one blank support listing `codes`. Returns how many were added.
 */
export async function appendGoalsToCurrentPlan(
  sb: Sb,
  a: { organizationId: string; clientId: string; goals: string[]; codes: string[] },
): Promise<number> {
  const planId = await currentPlanId(sb, { ...a, source: "pcsp_upload" });
  const { data, error } = await sb.from("client_goals").select("goal_text").eq("plan_id", planId).eq("status", "active");
  if (error) throw new Error(error.message);
  const texts = newGoalTexts(((data ?? []) as Array<{ goal_text: string }>).map((g) => g.goal_text), a.goals);
  return addGoals(sb, {
    ...a,
    planId,
    goals: texts.map((goal_text) => ({ goal_text, support_text: "", details: null, our_codes: a.codes })),
  });
}

interface ImportedPlanFields {
  plan_year: string | null;
  pcsp_expiration_date: string | null;
}

export interface ImportedPlan {
  start_date: string | null;
  end_date: string | null;
  status: Exclude<PlanStatus, "past">;
  label: string | null;
}

const RANGE = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*-\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/;
const p2 = (n: string | number) => String(n).padStart(2, "0");

function mdy(m: string, d: string, y: string): string | null {
  const v = `${y}-${p2(m)}-${p2(d)}`;
  return parseLocalDate(v) ? v : null;
}

/** "end date minus one year plus one day" for a plan known only by its end. */
function yearBefore(end: string): string | null {
  const d = parseLocalDate(end);
  if (!d) return null;
  const start = new Date(d.getFullYear() - 1, d.getMonth(), d.getDate() + 1);
  return `${start.getFullYear()}-${p2(start.getMonth() + 1)}-${p2(start.getDate())}`;
}

/**
 * The plan an import describes. Dates come from a "MM/DD/YYYY - MM/DD/YYYY"
 * plan year, else from the PCSP end date (start = a year before). A bare
 * "2025-2026" label gives no days, so the plan stays undated (label kept).
 */
export function planFromImport(c: ImportedPlanFields, today: string): ImportedPlan {
  const label = c.plan_year?.trim() || null;
  const m = label ? RANGE.exec(label) : null;
  let start_date: string | null = null;
  let end_date: string | null = null;
  if (m) {
    start_date = mdy(m[1], m[2], m[3]);
    end_date = mdy(m[4], m[5], m[6]);
  } else if (parseLocalDate(c.pcsp_expiration_date)) {
    end_date = String(c.pcsp_expiration_date).slice(0, 10);
    start_date = yearBefore(end_date);
  }
  const status =
    start_date && start_date > today
      ? "upcoming"
      : end_date && end_date < today
        ? "ended"
        : "current";
  return { start_date, end_date, status, label };
}

/**
 * Smart import: a plan year from an imported "plan year" / PCSP end date,
 * unless the client already has that plan year. Returns the new plan id, or
 * null when nothing was added.
 */
export async function importPlanYear(
  sb: Sb,
  a: { organizationId: string; clientId: string; userId?: string | null;
       plan_year: string | null; pcsp_expiration_date: string | null },
): Promise<string | null> {
  const m = planFromImport(a, todayYmd());
  if (!m.start_date && !m.end_date && !m.label) return null;
  const { data, error } = await sb.from("client_plans").select("id, start_date, end_date, label").eq("client_id", a.clientId);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as Array<{ start_date: string | null; end_date: string | null; label: string | null }>;
  const same = rows.some((r) =>
    m.start_date || m.end_date
      ? (!!m.start_date && r.start_date === m.start_date) || (!!m.end_date && r.end_date === m.end_date)
      : r.label === m.label,
  );
  if (same) return null;
  return insertPlan(sb, {
    organizationId: a.organizationId, clientId: a.clientId, userId: a.userId, source: "migrated",
    start_date: m.start_date, end_date: m.end_date, label: m.label,
  });
}
