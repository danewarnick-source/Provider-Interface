// "Draft with Nectar" on an RHS daily note (B17, Q4): Nectar combines that
// client's entries that day (goal boxes, other support, group activities,
// from every staff member) into one summary through the Bedrock path. The
// draft is checked (note-draft.ts: no name, number or date that isn't in the
// entries) and saved as draft_text with what it was drawn from; it is never
// the summary until the lead saves it. HHS has no Nectar: the host's note is
// the summary. Documentation edit at one of the caller's homes.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertBedrockConfigured, gatewayFetch } from "@/lib/ai-bedrock.server";
import { checkDraft, draftPrompt, draftSources, parseDraft } from "@/lib/scheduler/note-draft";
import { liveEntries } from "@/lib/scheduler/note-review";
import { saveDraft } from "@/lib/scheduler/note-review-write.server";
import { oneNote, reviewer } from "@/lib/scheduler/note-review-viewer.server";

const Input = z.object({
  organizationId: z.string().uuid(),
  clientId: z.string().uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

async function askNectar(system: string, user: string, orgId: string): Promise<string> {
  assertBedrockConfigured();
  const res = await gatewayFetch(
    {
      model: "bedrock",
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      response_format: { type: "json_object" },
    },
    { orgId },
  );
  if (res.status === 429) throw new Error("Nectar is busy. Try again in a moment.");
  if (!res.ok)
    throw new Error("Nectar couldn't draft this note. Write the summary yourself or try again.");
  const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return json.choices?.[0]?.message?.content ?? "";
}

export const draftNoteSummary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.infer<typeof Input>) => Input.parse(d))
  .handler(async ({ data, context }) => {
    const r = await reviewer(context, data.organizationId, "edit");
    const n = await oneNote(r, data.organizationId, data.clientId, data.date, "RHS");
    if (n.review?.approved_at) throw new Error("This note is approved. Use Amend to change it.");
    const live = [...liveEntries(n.entries)].sort((a, b) =>
      a.created_at.localeCompare(b.created_at),
    );
    if (!live.length) throw new Error("There are no entries to draft from yet.");
    const goalIds = [...new Set(live.map((e) => e.goal_id).filter((x): x is string => !!x))];
    const { data: goalRows } = goalIds.length
      ? await r.admin.from("client_goals").select("id, goal_text").in("id", goalIds)
      : { data: [] };
    const goals = new Map(
      ((goalRows ?? []) as { id: string; goal_text: string }[]).map((g) => [g.id, g.goal_text]),
    );
    const entries = live.map((e) => ({
      staff: n.staffNames.get(e.user_id) ?? "Staff",
      kind: e.entry_kind,
      goal: e.goal_id ? (goals.get(e.goal_id) ?? null) : null,
      text: e.narrative,
    }));
    const { system, user } = draftPrompt(n.client.firstName, entries);
    const raw = await askNectar(system, user, data.organizationId);
    const checked = checkDraft(parseDraft(raw), [...draftSources(entries), n.client.firstName]);
    if (!checked.ok) throw new Error(checked.error);
    await saveDraft(r.admin, data.organizationId, n, checked.text, {
      by: "nectar",
      entry_ids: live.map((e) => e.id),
      staff: [...new Set(entries.map((e) => e.staff))],
    });
    return { text: checked.text };
  });
