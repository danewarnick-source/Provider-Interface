// The Home shift page's data and writes (B14): getHomeShift, then each write
// through its server function with a toast and a reload. Note boxes autosave:
// typed text is kept here (drafts) and saved after a short pause, so the
// word counts and "Before you clock out" move as the person types
// (withDrafts in lib/scheduler/home-notes.ts). flush() saves anything still
// waiting; clock-out runs it first. Toasts carry no client names.
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useCurrentOrg } from "@/hooks/use-org";
import { boxKey } from "@/lib/scheduler/home-notes";
import {
  askNotesOverride,
  clockOutHomeShift,
  getHomeShift,
  setResidentDay,
} from "@/lib/scheduler/home-shift.functions";
import {
  markNotSupported,
  saveGroupActivity,
  saveHomeEntry,
  unpickGoal,
} from "@/lib/scheduler/home-notes.functions";

const SAVE_AFTER_MS = 700;
const errText = (e: unknown) => (e instanceof Error ? e.message : "That didn't save. Try again.");

export function useHomeShift(shiftId: string) {
  const orgId = useCurrentOrg().data?.organization_id;
  const qc = useQueryClient();
  const load = useServerFn(getHomeShift);
  const fns = {
    save: useServerFn(saveHomeEntry),
    unpick: useServerFn(unpickGoal),
    group: useServerFn(saveGroupActivity),
    skip: useServerFn(markNotSupported),
    day: useServerFn(setResidentDay),
    override: useServerFn(askNotesOverride),
    clockOut: useServerFn(clockOutHomeShift),
  };
  const key = ["home-shift", orgId, shiftId];
  const q = useQuery({
    enabled: !!orgId,
    queryKey: key,
    queryFn: () => load({ data: { organizationId: orgId!, shiftId } }),
  });
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const pending = useRef(new Map<string, () => Promise<void>>());
  const refresh = () => qc.invalidateQueries({ queryKey: key });
  const base = { organizationId: orgId ?? "", shiftId };

  /** Runs one write; toasts `done`, or the error's one line. */
  async function act(tag: string, op: () => Promise<unknown>, done: string | null) {
    setBusy(tag);
    try {
      await op();
      if (done) toast.success(done);
      await refresh();
      return true;
    } catch (e) {
      toast.error(errText(e));
      return false;
    } finally {
      setBusy(null);
    }
  }

  function type(clientId: string, kind: "goal" | "other", goalId: string | null, text: string) {
    const k = boxKey(clientId, kind, goalId);
    setDrafts((d) => ({ ...d, [k]: text }));
    const save = async () => {
      pending.current.delete(k);
      try {
        await fns.save({ data: { ...base, clientId, kind, goalId, text } });
      } catch (e) {
        toast.error(errText(e));
      }
    };
    pending.current.set(k, save);
    clearTimeout(timers.current.get(k));
    timers.current.set(
      k,
      setTimeout(() => void save(), SAVE_AFTER_MS),
    );
  }

  async function flush() {
    for (const t of timers.current.values()) clearTimeout(t);
    timers.current.clear();
    await Promise.all([...pending.current.values()].map((f) => f()));
    await refresh();
  }

  return {
    orgId,
    q,
    drafts,
    busy,
    type,
    flush,
    pickGoal: (clientId: string, goalId: string) =>
      act(
        `goal:${goalId}`,
        () => fns.save({ data: { ...base, clientId, kind: "goal", goalId, text: "" } }),
        null,
      ),
    unpickGoal: (clientId: string, goalId: string) => {
      const k = boxKey(clientId, "goal", goalId);
      clearTimeout(timers.current.get(k));
      pending.current.delete(k);
      setDrafts(({ [k]: _gone, ...rest }) => rest);
      return act(`goal:${goalId}`, () => fns.unpick({ data: { ...base, clientId, goalId } }), null);
    },
    addGroup: (clientIds: string[], text: string) =>
      act("group", () => fns.group({ data: { ...base, clientIds, text } }), "Group activity saved"),
    notSupported: (clientId: string, reason: Parameters<typeof fns.skip>[0]["data"]["reason"]) =>
      act(
        `skip:${clientId}`,
        () => fns.skip({ data: { ...base, clientId, reason } }),
        "Saved: you didn't support them",
      ),
    askOverride: (clientId: string) =>
      act(
        `ov:${clientId}`,
        () => fns.override({ data: { ...base, clientId } }),
        "Override asked. Your lead decides.",
      ),
    setDay: (clientId: string, absent: boolean, chip?: string, detail?: string) =>
      act(
        `day:${clientId}`,
        () => fns.day({ data: { ...base, clientId, absent, chip, detail } }),
        absent ? "Absence day saved" : "Marked home",
      ),
    clockOut: async () => {
      await flush();
      return act("clockout", () => fns.clockOut({ data: base }), "Clocked out · notes sent").then(
        (ok) => {
          if (ok) {
            void qc.invalidateQueries({ queryKey: ["active-shift"] });
            void qc.invalidateQueries({ queryKey: ["staff-completed-punches"] });
          }
          return ok;
        },
      );
    },
  };
}

export type HomeShiftCtl = ReturnType<typeof useHomeShift>;
