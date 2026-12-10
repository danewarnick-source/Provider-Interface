// A punch's History drawer (B9), opened by clicking a row on Scheduler › Time:
// the original clock-in and clock-out (always shown, never changed), the fix
// (who asked, the reason, when), the review (who, when, the note), whether an
// admin entered or fixed it, and edit_audit_history_log in plain words
// (historyLines). "Fix this punch" opens the correction form in place
// (Timesheets edit); the drawer asks before closing over unsaved typing.
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { DrawerShell } from "@/components/scheduler/board/board-ui";
import { historyLines } from "@/lib/scheduler/punch-history";
import { fmtStamp, isManual, type TimePunch } from "@/lib/scheduler/time-punches";
import { fmtClock } from "@/lib/scheduler/board-model";
import { FixPunchForm } from "./fix-punch-form";

const span = (a: string | null, b: string | null) =>
  a ? `${fmtStamp(a)} – ${b ? fmtClock(b) : "no clock-out"}` : "—";

const REVIEW: Record<string, string> = {
  clean: "No fix asked for",
  needs_review: "Fix waiting for review",
  approved: "Approved",
  rejected: "Sent back for more detail",
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-1 rounded-lg border border-[var(--hive-border)] p-3 text-sm">
      <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--hive-text-muted)]">
        {title}
      </h3>
      {children}
    </section>
  );
}

export function PunchHistoryDrawer({
  orgId,
  punch: p,
  names,
  canFix,
  onClose,
}: {
  orgId: string;
  punch: TimePunch;
  names: Record<string, string>;
  canFix: boolean;
  onClose: () => void;
}) {
  const [fixing, setFixing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const name = (id: string | null) => (id ? (names[id] ?? "Someone") : "Someone");
  const adminFix = p.is_edited_by_admin && p.reviewed_by && p.reviewed_by === p.edited_by;
  const lines = historyLines(p.edit_audit_history_log, name);

  return (
    <DrawerShell
      open
      onClose={onClose}
      kicker={`${name(p.staff_id)} · ${p.service_type_code}`}
      title="Punch history"
      dirty={dirty}
      unsaved="this correction"
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Close
          </Button>
          {!fixing && (
            <Button
              className="min-h-11"
              disabled={!canFix}
              title={canFix ? undefined : "Needs Timesheets edit access."}
              onClick={() => setFixing(true)}
            >
              Fix this punch
            </Button>
          )}
        </>
      }
    >
      {!canFix && (
        <p className="text-xs text-[var(--hive-text-muted)]">
          Fixing a punch needs Timesheets edit access.
        </p>
      )}
      <Section title="Original punch">
        <p className="font-semibold">{span(p.clock_in_timestamp, p.clock_out_timestamp)}</p>
        <p className="text-xs text-[var(--hive-text-muted)]">
          {p.shift_entry_type === "Manual_Entry"
            ? `Entered by ${p.edited_by_admin_name ?? "an admin"}, not a GPS punch.`
            : "As punched. This never changes."}
        </p>
      </Section>
      {fixing && (
        <Section title="Fix this punch">
          <FixPunchForm
            orgId={orgId}
            punch={p}
            onDirty={setDirty}
            onDone={() => setFixing(false)}
          />
        </Section>
      )}
      {p.corrected_clock_in || p.corrected_clock_out ? (
        <Section title={adminFix ? "Admin correction" : "Fix asked for"}>
          <p className="font-semibold">{span(p.corrected_clock_in, p.corrected_clock_out)}</p>
          <p>
            {adminFix ? (p.edited_by_admin_name ?? name(p.edited_by)) : name(p.edited_by)}
            {p.edited_at ? ` · ${fmtStamp(p.edited_at)}` : ""}
          </p>
          {p.edit_reason && <p className="text-[var(--hive-text-muted)]">“{p.edit_reason}”</p>}
        </Section>
      ) : null}
      <Section title="Review">
        <p className="font-semibold">
          {REVIEW[p.review_status ?? "clean"] ?? p.review_status}
          {isManual(p) ? " · Manual" : ""}
        </p>
        {p.reviewed_by && (
          <p>
            {name(p.reviewed_by)}
            {p.reviewed_at ? ` · ${fmtStamp(p.reviewed_at)}` : ""}
          </p>
        )}
        {p.review_note && <p className="text-[var(--hive-text-muted)]">Note: “{p.review_note}”</p>}
      </Section>
      <Section title="History">
        {lines.length ? (
          <ul className="space-y-1">
            {lines.map((l, i) => (
              <li key={i}>
                {l.at && (
                  <span className="text-xs text-[var(--hive-text-muted)]">{fmtStamp(l.at)} · </span>
                )}
                {l.text}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[var(--hive-text-muted)]">No changes since the punch.</p>
        )}
      </Section>
    </DrawerShell>
  );
}
