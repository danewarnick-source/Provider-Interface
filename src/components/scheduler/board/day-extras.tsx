// What a board cell shows besides shift chips: grey "off" chips (time off,
// "With host", "no staff needed"), at a staffed home the day's red
// "No one 3p–7p ›" gap bars (coverage.ts) that open the gap dialog (B7), and
// on a host home client's row the host away state of the day (B7b).
import { Link } from "@tanstack/react-router";
import { minuteSpan } from "@/lib/scheduler/coverage";
import { awayStateOn } from "@/lib/scheduler/host-away";
import type { BoardTeam } from "@/lib/scheduler/board-model";
import type { Board } from "./board-context";

export function OffChip({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="mb-1 rounded-md bg-[var(--hive-muted-surface)] px-1.5 py-1 text-[11px] leading-tight text-[var(--hive-text-muted)]">
      <b className="block text-[var(--hive-text)]">{title}</b>
      {sub}
    </div>
  );
}

/** A day's "no staff needed" blocks and gap bars at a home. */
export function DayCoverage({ b, teamId, day }: { b: Board; teamId: string; day: string }) {
  const c = b.coverage.get(teamId)?.find((x) => x.day === day);
  if (!c) return null;
  return (
    <>
      {c.noStaff.map((x) => (
        <OffChip
          key={x.id}
          title={`${minuteSpan(x.from, x.to)} · no staff needed`}
          sub={x.reason}
        />
      ))}
      {c.gaps.map((g) => (
        <button
          key={g.from}
          type="button"
          onClick={() => b.open({ kind: "gap", gap: g })}
          className="mb-1 block min-h-8 w-full rounded-md bg-[var(--hive-danger-soft)] px-1.5 py-1 text-left text-[11.5px] font-bold text-[var(--hive-danger)]"
        >
          No one {minuteSpan(g.from, g.to)}
          {g.short > 1 ? ` · short ${g.short}` : ""} ›
        </button>
      ))}
    </>
  );
}

/**
 * A host home client's day: "With host · Not scheduled", or while the host is
 * away "no coverage" (red) / "coverage open" (amber), both opening the Host
 * away rows in Needs you, or "covered" / "staying elsewhere" (grey).
 */
export function HostAwayDay({ b, home, day }: { b: Board; home: BoardTeam; day: string }) {
  const residents = b.data.clients.filter((c) => c.team_id === home.id).map((c) => c.id);
  const state = awayStateOn(day, home, b.data.timeOff, residents, b.data.shifts);
  if (!state) return <OffChip title="With host" sub="Not scheduled" />;
  if (state === "covered") return <OffChip title="Host away" sub="Covered" />;
  if (state === "elsewhere") return <OffChip title="Host away" sub="Staying elsewhere" />;
  const open = state === "open";
  return (
    <Link
      to="/dashboard/scheduler/needs"
      search={{ kind: "host_away" }}
      className={`mb-1 block min-h-8 w-full rounded-md px-1.5 py-1 text-left text-[11.5px] font-bold ${
        open
          ? "bg-[var(--hive-gold-soft)] text-[var(--hive-text)]"
          : "bg-[var(--hive-danger-soft)] text-[var(--hive-danger)]"
      }`}
    >
      Host away · {open ? "coverage open" : "no coverage"} ›
    </Link>
  );
}
