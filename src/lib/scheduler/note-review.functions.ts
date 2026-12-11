// Review notes (B16) and the daily note's reads and Approve (B17).
//  - listReviewNotes: one table per home the caller reviews, for one day:
//    Client · Code · Written by · Entries · Status (note-review.ts).
//  - approveReadyNotes: "Approve N ready" at one home approves only Ready.
//  - getDailyNote: one client's note for a day: summary, Nectar's draft,
//    entries in time order with staff names and kind labels, contract check.
//  - approveDailyNote: Approve as <name> (locks; note-review-write.server.ts).
// Documentation view to read, edit to approve; homes per visibleHomes.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { loadDayNotes, liveIds } from "@/lib/scheduler/note-review-load.server";
import { currentText, readAmendments } from "@/lib/scheduler/note-amendments";
import { entryKindLabel, noteAuthors, type NoteStatus } from "@/lib/scheduler/note-review";
import { approveDayNote, canEditNotes } from "@/lib/scheduler/note-review-write.server";
import { checkDay, oneNote, reviewer } from "@/lib/scheduler/note-review-viewer.server";
import { staffNameMap } from "@/lib/scheduler/staff-lookup";

const uuid = z.string().uuid();
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const code = z.enum(["RHS", "HHS"]);

export type ReviewTableRow = {
  clientId: string;
  name: string;
  code: "RHS" | "HHS";
  writtenBy: string[];
  entries: number;
  status: NoteStatus;
  /** The first check that isn't met, for Missing info. */
  problem: string | null;
};

const DayInput = z.object({ organizationId: uuid, date: ymd });

export const listReviewNotes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.infer<typeof DayInput>) => DayInput.parse(d))
  .handler(async ({ data, context }) => {
    const r = await reviewer(context, data.organizationId, "view");
    checkDay(data.date, r.today);
    const notes = await loadDayNotes(r.admin, data.organizationId, r.homes, data.date, r.today);
    const leads = await staffNameMap(
      r.admin,
      r.homes.map((h) => h.manager_id).filter((x): x is string => !!x),
    );
    return {
      canApprove: canEditNotes(r.access),
      homes: r.homes.map((h) => ({
        id: h.id,
        name: h.team_name,
        kind: h.team_type,
        lead: h.manager_id ? (leads.get(h.manager_id) ?? null) : null,
        rows: notes
          .filter((n) => n.home.id === h.id)
          .map((n): ReviewTableRow => ({
            clientId: n.client.id,
            name: n.client.name,
            code: n.code,
            writtenBy: noteAuthors(n),
            entries: liveIds(n).length,
            status: n.status,
            problem: n.status === "missing" ? (n.checks.find((c) => !c.ok)?.value ?? null) : null,
          })),
      })),
    };
  });

const HomeInput = DayInput.extend({ homeId: uuid });

export const approveReadyNotes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.infer<typeof HomeInput>) => HomeInput.parse(d))
  .handler(async ({ data, context }) => {
    const r = await reviewer(context, data.organizationId, "edit");
    checkDay(data.date, r.today);
    const home = r.homes.find((h) => h.id === data.homeId);
    if (!home) throw new Error("That home isn't one of yours.");
    const ready = (
      await loadDayNotes(r.admin, data.organizationId, [home], data.date, r.today)
    ).filter((n) => n.status === "ready");
    for (const n of ready) await approveDayNote(r.admin, data.organizationId, n, r.userId);
    return { count: ready.length };
  });

const NoteInput = z.object({
  organizationId: uuid,
  clientId: uuid,
  date: ymd,
  code: code.optional(),
});

export const getDailyNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.infer<typeof NoteInput>) => NoteInput.parse(d))
  .handler(async ({ data, context }) => {
    const r = await reviewer(context, data.organizationId, "view");
    const n = await oneNote(r, data.organizationId, data.clientId, data.date, data.code);
    const goalIds = [...new Set(n.entries.map((e) => e.goal_id).filter((x): x is string => !!x))];
    const goals = new Map<string, string>(
      goalIds.length
        ? (
            ((
              await r.admin
                .from("client_goals")
                .select("id, goal_text")
                .eq("organization_id", data.organizationId)
                .in("id", goalIds)
            ).data ?? []) as { id: string; goal_text: string }[]
          ).map((g) => [g.id, g.goal_text])
        : [],
    );
    const rv = n.review;
    const people = await staffNameMap(
      r.admin,
      [rv?.summary_by, rv?.approved_by, r.userId].filter((x): x is string => !!x),
    );
    const amendments = readAmendments(rv?.amendments);
    return {
      canEdit: canEditNotes(r.access),
      viewerName: people.get(r.userId) ?? "Lead",
      clientId: n.client.id,
      firstName: n.client.firstName,
      name: n.client.name,
      homeName: n.home.team_name,
      code: n.code,
      date: n.date,
      status: n.status,
      dayKind: n.dayKind,
      absence: n.absence,
      checks: n.checks,
      summary: rv?.summary ?? null,
      summaryBy: rv?.summary_by ? (people.get(rv.summary_by) ?? null) : null,
      summaryAt: rv?.summary_at ?? null,
      draft: rv?.draft_text ? { text: rv.draft_text, at: rv.drafted_at } : null,
      approvedBy: rv?.approved_by ? (people.get(rv.approved_by) ?? null) : null,
      approvedAt: rv?.approved_at ?? null,
      amendments,
      text: currentText(rv?.summary ?? null, amendments),
      entries: n.entries.map((e) => ({
        id: e.id,
        staffName: n.staffNames.get(e.user_id) ?? "Staff",
        kind: entryKindLabel(e.entry_kind),
        group: !!e.group_id,
        goal: e.goal_id ? (goals.get(e.goal_id) ?? null) : null,
        narrative: e.narrative,
        status: e.status,
        denialReason: e.denial_reason,
        originalText: e.original_text,
        at: e.created_at,
      })),
    };
  });

export type DailyNoteView = Awaited<ReturnType<typeof getDailyNote>>;

const ApproveInput = NoteInput.extend({ code });

export const approveDailyNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.infer<typeof ApproveInput>) => ApproveInput.parse(d))
  .handler(async ({ data, context }) => {
    const r = await reviewer(context, data.organizationId, "edit");
    const n = await oneNote(r, data.organizationId, data.clientId, data.date, data.code);
    await approveDayNote(r.admin, data.organizationId, n, r.userId);
    return { ok: true };
  });
