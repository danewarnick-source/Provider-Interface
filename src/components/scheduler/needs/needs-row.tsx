// One Needs you row (B5): its tag, where and when, why, and its fix buttons
// (the plan's behavior table). Drawers (Find staff, the overtime list) are the
// board's, opened through the board context the page provides; the other
// buttons are useNeedsActions; a coverage gap opens the board's gap dialog
// (B7); a host away row adds coverage shifts, records that the residents stay
// elsewhere, finds staff or cancels coverage no longer needed (B7b); a missed
// visit's "They worked it: add the punch" opens Add a punch on that shift
// (B9; the row clears once the punch exists); a give-away is split or kept
// (B13); a notes override is given with a reason (B14); the escalation line and Start /
// Stop escalation are EscalationControls. A button the viewer can't use is
// disabled and says why underneath.
import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useAccess } from "@/hooks/use-access";
import { NEED_TAG, type NeedItem } from "@/lib/scheduler/needs-items";
import { firstName, useBoard } from "@/components/scheduler/board/board-context";
import { newDraft } from "@/components/scheduler/board/add-draft";
import { onCalendar } from "@/lib/scheduler/coverage";
import { AddPunchDialog } from "@/components/scheduler/time/add-punch-dialog";
import { EscalationControls } from "./escalation-controls";
import { GiveOverrideDialog } from "./give-override";
import { Actions, Row, TAG_COLOR, type Act } from "./needs-row-parts";
import type { NeedsActions } from "./use-needs-actions";

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

export function NeedsRow({ item: i, act }: { item: NeedItem; act: NeedsActions }) {
  const b = useBoard();
  const nav = useNavigate();
  const [phone, setPhone] = useState(false);
  const [adding, setAdding] = useState(false);
  const [overriding, setOverriding] = useState(false);
  const canPunch = useAccess().canCategory("timesheets", "edit");
  const loaded = !!i.shiftId && b.shifts.some((s) => s.id === i.shiftId);
  const shift = b.shifts.find((s) => s.id === i.shiftId);
  const edit = b.canEdit ? null : "Needs Scheduling edit access.";
  const who = firstName(i.staffId ? (b.staff.get(i.staffId)?.name ?? "them") : "them");
  const find = (label: string): Act => ({
    label,
    onClick: () => b.open({ kind: "find", id: i.shiftId! }),
    off: edit ?? (loaded ? null : "Open it from the board for that week."),
  });
  const call: Act = { label: `Call ${who}`, onClick: () => setPhone(true) };
  const askPunch: Act = {
    label: i.askedAt ? `Asked at ${clock(i.askedAt)}` : "Ask them to fix their punch",
    onClick: () => act.askPunch(i.key, i.shiftId!, who),
    off:
      edit ?? (i.askedAt ? `Asked at ${clock(i.askedAt)}. They get one notice per shift.` : null),
  };
  const decide = i.approve && !i.approve.ok ? i.approve.reason : null;

  const acts: Record<NeedItem["kind"], Act[]> = {
    callout: [
      find("Find staff"),
      { label: "Done", onClick: () => act.done(i.key, i.refId!), off: edit },
    ],
    late: [call, find("Find cover"), askPunch],
    missed: [
      {
        label: "They worked it: add the punch",
        onClick: () => setAdding(true),
        off: !canPunch
          ? "Adding a punch needs Timesheets edit access."
          : loaded
            ? null
            : "Open it from the board for that week.",
      },
      call,
      askPunch,
      { label: "Didn't happen", onClick: () => act.didntHappen(i.key, i.shiftId!), off: edit },
    ],
    open: [
      find("Find staff"),
      {
        label: i.offered ? "Offer again" : "Offer",
        onClick: () => void b.actions.offer([i.shiftId!]),
        off: edit,
      },
    ],
    one_to_one: [],
    coverage_gap: [],
    host_away: [],
    claim: [
      { label: "Approve", onClick: () => act.claim(i.key, i.shiftId!, true), off: decide },
      { label: "Not this time", onClick: () => act.claim(i.key, i.shiftId!, false), off: decide },
    ],
    swap: [
      { label: "Approve swap", onClick: () => act.swapOk(i.key, i.refId!), off: decide },
      { label: "Deny", onClick: () => act.swapNo(i.key, i.refId!), off: decide },
    ],
    give_away: [
      {
        label: i.part ? "Split and offer the part" : "Make it open and offer it",
        onClick: () => act.giveSplit(i.key, i.refId!, !!i.part),
        off: decide,
      },
      { label: "Keep whole shift", onClick: () => act.giveKeep(i.key, i.refId!), off: decide },
    ],
    timeoff: [
      { label: "Approve", onClick: () => act.timeOff(i.key, i.refId!, true), off: decide },
      { label: "Not approved", onClick: () => act.timeOff(i.key, i.refId!, false), off: decide },
    ],
    uncovered: [
      {
        label: "Make it open",
        onClick: () => shift && void b.actions.makeOpen(shift),
        off: edit ?? (shift ? null : "Open it from the board for that week."),
      },
      find("Find staff"),
    ],
    punch_fix: [
      { label: "Approve fix", onClick: () => act.approveFix(i.key, i.refId!), off: decide },
      { label: "Ask for more detail", onClick: () => act.moreDetail(i.key, i.refId!), off: decide },
    ],
    notes_override: [{ label: "Give override", onClick: () => setOverriding(true), off: decide }],
    card_expired: [],
    card_expiring: [],
    auth: [
      {
        label: "See authorizations",
        onClick: () => void nav({ to: "/dashboard/scheduler", search: { view: "clients" } }),
      },
    ],
    overtime: [{ label: "See their shifts", onClick: () => b.open({ kind: "list", which: "ot" }) }],
  };
  acts.one_to_one = acts.open;
  if (i.gap) {
    const gap = i.gap;
    const cal = onCalendar(gap.day, gap.from, gap.to);
    const addGap: Act = {
      label: "Add a shift for the gap",
      onClick: () =>
        b.open({
          kind: "add",
          draft: {
            ...newDraft(b, { day: cal.day, placeKey: `team:${gap.teamId}` }),
            start: cal.start,
            end: cal.end,
            shiftType: null,
          },
        }),
      off: edit,
    };
    acts.coverage_gap = [
      ...(i.shiftId ? acts.open : [addGap]),
      { label: "No staff needed…", onClick: () => b.open({ kind: "gap", gap }), off: edit },
    ];
  }
  if (i.hostAway) {
    const h = i.hostAway;
    const ref = { teamId: h.teamId, timeOffId: i.refId ?? "" };
    acts.host_away = [
      ...(h.addShifts
        ? [{ label: "Add coverage shifts", onClick: () => act.addCoverage(i.key, ref), off: edit }]
        : []),
      ...(h.elsewhere
        ? [
            {
              label: "They'll stay somewhere else",
              onClick: () => act.staysElsewhere(i.key, ref),
              off: edit,
            },
          ]
        : []),
      ...(i.shiftId ? [find("Find staff")] : []),
      ...(h.cancel.length
        ? [{ label: "Cancel these", onClick: () => act.cancelCoverage(i.key, h.cancel), off: edit }]
        : []),
    ];
  }
  const card: Act[] = [
    ...(i.href ? [{ label: "Open in Evidence", onClick: () => void nav({ href: i.href! }) }] : []),
    {
      label: i.askedAt ? `Reminded at ${clock(i.askedAt)}` : "Send a reminder",
      onClick: () => act.remind(i.key, i.staffId!, i.cardLabel ?? "card"),
      off: edit ?? (i.askedAt ? "One reminder a day." : null),
    },
  ];
  acts.card_expired = card;
  acts.card_expiring = card;

  return (
    <Row
      onOpen={
        loaded
          ? () => b.open({ kind: "shift", id: i.shiftId! })
          : i.gap
            ? () => b.open({ kind: "gap", gap: i.gap! })
            : undefined
      }
      tag={
        <span
          className={`text-[10.5px] font-extrabold uppercase tracking-wider ${TAG_COLOR[i.level]}`}
        >
          {NEED_TAG[i.kind]}
        </span>
      }
      title={i.title}
      why={i.why}
    >
      <Actions acts={acts[i.kind]} busy={act.busy === i.key} />
      <EscalationControls item={i} act={act} canEdit={b.canEdit} />
      {adding && (
        <div onClick={(e) => e.stopPropagation()}>
          <AddPunchDialog shiftId={i.shiftId} onClose={() => setAdding(false)} />
        </div>
      )}
      {overriding && (
        <div onClick={(e) => e.stopPropagation()}>
          <GiveOverrideDialog
            orgId={b.orgId}
            timesheetId={i.refId!}
            onClose={() => setOverriding(false)}
          />
        </div>
      )}
      {phone && (
        <p className="select-all text-sm font-semibold" onClick={(e) => e.stopPropagation()}>
          {i.phone ?? `No phone on file for ${who}.`}
        </p>
      )}
    </Row>
  );
}
