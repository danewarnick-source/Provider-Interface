// The daily note's data and actions (B17): getDailyNote, and every write
// (draft, save summary, approve, amend, send back) as a mutation that
// reloads the note and Review notes after it. Toasts never name the client.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useCurrentOrg } from "@/hooks/use-org";
import { draftNoteSummary } from "@/lib/scheduler/note-draft.functions";
import {
  amendDailyNote,
  saveNoteSummary,
  sendBackNoteEntry,
} from "@/lib/scheduler/note-edit.functions";
import { approveDailyNote, getDailyNote } from "@/lib/scheduler/note-review.functions";

export type NoteKey = { clientId: string; date: string; code?: "RHS" | "HHS" };

const errorText = (e: unknown) => (e instanceof Error ? e.message : "That didn't save. Try again.");

export function useDailyNote(key: NoteKey) {
  const { data: org } = useCurrentOrg();
  const orgId = org?.organization_id;
  const qc = useQueryClient();
  const get = useServerFn(getDailyNote);
  const draftFn = useServerFn(draftNoteSummary);
  const saveFn = useServerFn(saveNoteSummary);
  const approveFn = useServerFn(approveDailyNote);
  const amendFn = useServerFn(amendDailyNote);
  const sendBackFn = useServerFn(sendBackNoteEntry);

  const q = useQuery({
    enabled: !!orgId,
    queryKey: ["daily-note", orgId, key.clientId, key.date, key.code ?? null],
    queryFn: () => get({ data: { organizationId: orgId!, ...key } }),
  });
  const note = q.data;
  const base = () => ({
    organizationId: orgId!,
    clientId: key.clientId,
    date: key.date,
    code: note!.code,
  });
  const done = (msg: string) => async () => {
    toast.success(msg);
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["daily-note", orgId, key.clientId, key.date] }),
      qc.invalidateQueries({ queryKey: ["review-notes", orgId] }),
    ]);
  };
  const onError = (e: unknown) => toast.error(errorText(e));

  return {
    q,
    orgId,
    draft: useMutation({
      mutationFn: () =>
        draftFn({ data: { organizationId: orgId!, clientId: key.clientId, date: key.date } }),
      onSuccess: done("Draft by Nectar ready · read it, then use it or write your own"),
      onError,
    }),
    save: useMutation({
      mutationFn: (text: string) => saveFn({ data: { ...base(), text } }),
      onSuccess: done("Saved · entries unchanged"),
      onError,
    }),
    approve: useMutation({
      mutationFn: () => approveFn({ data: base() }),
      onSuccess: done("Approved"),
      onError,
    }),
    amend: useMutation({
      mutationFn: (v: { reason: string; text: string }) => amendFn({ data: { ...base(), ...v } }),
      onSuccess: done("Amendment saved"),
      onError,
    }),
    sendBack: useMutation({
      mutationFn: (v: { entryId: string; reason: string; staff: string }) =>
        sendBackFn({ data: { ...base(), entryId: v.entryId, reason: v.reason } }),
      onSuccess: async (_r, v) => done(`Sent back to ${v.staff}`)(),
      onError,
    }),
  };
}

export type DailyNoteCtl = ReturnType<typeof useDailyNote>;
