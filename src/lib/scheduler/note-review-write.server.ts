// Writes for the daily note (B17), with the service role after
// note-review.functions.ts has checked Documentation access and that the
// note is at one of the caller's homes (note-review-load.server.ts).
//  - approveDayNote: Approve as <name> (Q5): every counted entry of that
//    client, day and code becomes 'approved' (approved_by / at, so progress
//    summaries and audits keep reading approved daily_logs), then the review
//    row is approved with its summary (RHS: the lead's; HHS: the host's
//    note). After that the live trigger refuses any change but amendments.
//  - saveSummary / saveDraft / amendNote / sendBackEntry.
// No client names in notifications.
import { hasCategory } from "../access/can.ts";
import type { MemberAccess } from "../access/member.ts";
import { notify } from "./notify.ts";
import { addAmendment, readAmendments } from "./note-amendments.ts";
import { approveProblem, hhsSummary, liveEntries } from "./note-review.ts";
import type { DayNote } from "./note-review-load.server.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

const ON_CONFLICT = "organization_id,client_id,note_date,service_code";

const keyOf = (orgId: string, n: DayNote) => ({
  organization_id: orgId,
  client_id: n.client.id,
  note_date: n.date,
  service_code: n.code,
});

const fail = (r: { error: { message: string } | null }) => {
  if (r.error) throw new Error(r.error.message);
};

export const canEditNotes = (access: Pick<MemberAccess, "categories">) =>
  hasCategory(access.categories, "documentation", "edit");

export async function approveDayNote(admin: Db, orgId: string, n: DayNote, userId: string) {
  const live = liveEntries(n.entries);
  const problem = approveProblem(n.status, n.checks, live.length);
  if (problem) throw new Error(problem);
  const at = new Date().toISOString();
  fail(
    await admin
      .from("daily_logs")
      .update({ status: "approved", approved_by: userId, approved_at: at })
      .eq("organization_id", orgId)
      .in(
        "id",
        live.map((e) => e.id),
      )
      .neq("status", "rejected"),
  );
  const summary = n.code === "HHS" ? hhsSummary(live) : n.review!.summary;
  fail(
    await admin.from("daily_note_reviews").upsert(
      {
        ...keyOf(orgId, n),
        summary,
        ...(n.code === "HHS" ? { summary_at: at } : {}),
        approved_by: userId,
        approved_at: at,
      },
      { onConflict: ON_CONFLICT },
    ),
  );
}

const refuseApproved = (n: DayNote) => {
  if (n.review?.approved_at) throw new Error("This note is approved. Use Amend to change it.");
};

/** Edit summary (RHS): the lead's text; the entries are never changed. */
export async function saveSummary(
  admin: Db,
  orgId: string,
  n: DayNote,
  userId: string,
  text: string,
) {
  refuseApproved(n);
  if (n.code !== "RHS") throw new Error("A host-home note's summary is the host's note.");
  const summary = text.trim();
  if (!summary) throw new Error("Write the summary first.");
  fail(
    await admin
      .from("daily_note_reviews")
      .upsert(
        { ...keyOf(orgId, n), summary, summary_by: userId, summary_at: new Date().toISOString() },
        { onConflict: ON_CONFLICT },
      ),
  );
}

/** Nectar's draft, kept apart from the summary and shown as a draft. */
export async function saveDraft(
  admin: Db,
  orgId: string,
  n: DayNote,
  text: string,
  source: Record<string, unknown>,
) {
  refuseApproved(n);
  fail(
    await admin.from("daily_note_reviews").upsert(
      {
        ...keyOf(orgId, n),
        draft_text: text,
        draft_source: source,
        drafted_at: new Date().toISOString(),
      },
      { onConflict: ON_CONFLICT },
    ),
  );
}

/** Amend: reason + new text appended; the approved text stays on record. */
export async function amendNote(
  admin: Db,
  n: DayNote,
  by: { id: string; name: string },
  reason: string,
  text: string,
) {
  if (!n.review?.approved_at) throw new Error("Only an approved note is amended. Edit it instead.");
  const next = addAmendment(readAmendments(n.review.amendments), n.review.summary, {
    reason,
    text,
    by: by.id,
    byName: by.name,
    at: new Date().toISOString(),
  });
  if (!next.ok) throw new Error(next.error);
  fail(
    await admin.from("daily_note_reviews").update({ amendments: next.list }).eq("id", n.review.id),
  );
}

/** Send back: the entry goes back to its writer with the reason (their phone's "Sent back to you"). */
export async function sendBackEntry(
  admin: Db,
  orgId: string,
  n: DayNote,
  entryId: string,
  userId: string,
  reason: string,
) {
  refuseApproved(n);
  const why = reason.trim();
  if (!why) throw new Error("Pick or write a reason.");
  const e = n.entries.find((x) => x.id === entryId);
  if (!e) throw new Error("That entry isn't on this note. Reload the page.");
  if (e.status === "rejected") throw new Error("That entry is already sent back.");
  if (e.status === "approved") throw new Error("That entry is approved.");
  fail(
    await admin
      .from("daily_logs")
      .update({
        status: "rejected",
        denial_reason: why,
        denied_by: userId,
        denied_at: new Date().toISOString(),
      })
      .eq("id", e.id)
      .eq("organization_id", orgId)
      .neq("status", "approved"),
  );
  await notify(admin, {
    organization_id: orgId,
    type: "daily_log_exception",
    related_type: "daily_note_sent_back",
    related_id: e.id,
    recipient_user_id: e.user_id,
    recipient_role: "staff",
    urgency: "normal",
    title: "A note was sent back to you",
    body: "Your lead sent back an entry with a reason. Fix it on My Schedule › Today.",
    link_to: "/dashboard/schedule",
  });
}
