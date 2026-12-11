// One shift on My Schedule › Schedule (B12): time, place, code and its state
// (Confirmed ✓, Called out, or a Confirm button). Tapping the row opens the
// shift page (a home shift's is the Home shift page, B14); Confirm doesn't. Give away or swap is on Requests (B13).
import { useNavigate } from "@tanstack/react-router";
import { fmtSpan } from "@/lib/scheduler/board-model";
import { hhsVisitLabel } from "@/lib/scheduler/hhs-visit";
import { isHomeShift } from "@/lib/scheduler/home-notes";
import { placeLine, shiftButtons, type MyShift } from "@/lib/scheduler/phone";
import { CodeTag, Pill } from "@/components/scheduler/board/board-ui";
import { ConfirmButton } from "./today-card";

export function ScheduleRow({ s, orgId, now }: { s: MyShift; orgId: string; now: Date }) {
  const navigate = useNavigate();
  const b = shiftButtons(s, { now, clockedIn: false });
  const code = (s.service_code ?? "").toUpperCase();
  const open = () => {
    if (!b.details) return;
    void navigate({
      to: isHomeShift(s) ? "/dashboard/home-shift/$shiftId" : "/dashboard/shift/$shiftId",
      params: { shiftId: s.id },
    });
  };
  return (
    <div
      role={b.details ? "link" : undefined}
      tabIndex={b.details ? 0 : undefined}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === "Enter") open();
      }}
      className={`flex items-center gap-3 rounded-lg border border-[var(--hive-border)] bg-[var(--hive-surface)] p-3 ${b.details ? "cursor-pointer hover:border-[var(--hive-gold)]" : ""}`}
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold tabular-nums">{fmtSpan(s)}</p>
        <p className="truncate text-sm">{placeLine(s)}</p>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--hive-text-muted)]">
          <CodeTag code={s.service_code} />
          {hhsVisitLabel(code, s.is_host_home)}
        </p>
      </div>
      <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
        {s.called_out ? (
          <Pill tone="warn">Called out</Pill>
        ) : s.confirmed_at ? (
          <Pill tone="ok">Confirmed ✓</Pill>
        ) : b.confirm ? (
          <ConfirmButton orgId={orgId} shiftId={s.id} primary={false} />
        ) : null}
      </div>
    </div>
  );
}
