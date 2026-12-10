// The rows of the week grid for each view. Homes & programs: one row per
// staffed home or day program; its name opens the home page, and each day
// shows its "no staff needed" blocks and red "No one 3p–7p ›" gap bars
// (coverage.ts) that open the gap dialog.
// Team members: an Open shifts row, then one row per person with an hours
// meter, time off, grey "Unavailable · Every Tue" / "Off weekend" days from
// their availability (B13) and a + that locks Add shift to them. Clients: client-rows.tsx.
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  clientPlace,
  homeCode,
  inFilter,
  isOpenShift,
  shiftPlace,
  shiftsOnDay as on,
  staffHours,
  type BoardShift,
  type FilterKey,
  type View,
} from "@/lib/scheduler/board-model";
import type { AddDraft, Board } from "./board-context";
import { newDraft } from "./add-draft";
import { CodeTag, Head, Meter } from "./board-ui";
import type { OutlookRow } from "@/lib/scheduler/auth-outlook-load";
import { availabilityChips } from "@/lib/scheduler/availability";
import { DayCoverage, OffChip } from "./day-extras";
import { clientRows } from "./client-rows";

export type BoardRow = {
  key: string;
  head: ReactNode;
  shiftsOn: (day: string) => BoardShift[];
  extrasOn?: (day: string) => ReactNode;
  addAt?: (day: string) => AddDraft | null;
  /** Dropping a chip here from another row puts this on the shift (Team members: the person). */
  dropPatch?: Partial<BoardShift>;
};

function homeRows(b: Board, filter: FilterKey, live: BoardShift[]): BoardRow[] {
  return b.data.teams
    .filter((t) => homeCode(t.team_type) && inFilter(filter, t.id))
    .map((t) => {
      const mine = live.filter(
        (s) => !s.parent_shift_id && shiftPlace(s, b.clients, b.teams) === t.id,
      );
      const residents = b.data.clients.filter((c) => c.team_id === t.id).length;
      return {
        key: `team:${t.id}`,
        head: (
          <Head
            title={
              <Link
                to="/dashboard/scheduler/homes/$teamId"
                params={{ teamId: t.id }}
                className="hover:underline"
              >
                {t.team_name}
              </Link>
            }
            sub={
              <>
                <CodeTag code={homeCode(t.team_type)} /> · {residents} residents
              </>
            }
          />
        ),
        shiftsOn: (d) => on(mine, d),
        extrasOn: (d) => <DayCoverage b={b} teamId={t.id} day={d} />,
        addAt: (d) => newDraft(b, { day: d, placeKey: `team:${t.id}` }),
      };
    });
}

function staffRows(b: Board, filter: FilterKey, live: BoardShift[]): BoardRow[] {
  const inPlace = (s: BoardShift) => inFilter(filter, shiftPlace(s, b.clients, b.teams));
  const open = live.filter((s) => isOpenShift(s) && inPlace(s));
  const openRow: BoardRow = {
    key: "open",
    head: <Head title="Open shifts" sub={open.length ? `${open.length} to fill` : "All filled"} />,
    shiftsOn: (d) => on(open, d),
  };
  const people = b.data.staff.filter(
    (p) =>
      filter === "all" ||
      live.some((s) => s.staff_id === p.id && inPlace(s)) ||
      b.data.assigns.some(
        (a) => a.staff_id === p.id && clientPlace(b.clients.get(a.client_id), b.teams) === filter,
      ),
  );
  return [
    openRow,
    ...people.map((p): BoardRow => {
      const mine = live.filter((s) => s.staff_id === p.id);
      const h = staffHours(mine, p.id);
      const over = h > b.data.otHours;
      const off = b.data.timeOff.filter((t) => t.staff_id === p.id);
      const avail = b.data.availability.get(p.id);
      return {
        key: `staff:${p.id}`,
        head: (
          <Head title={p.name}>
            <Meter
              pct={(h / 48) * 100}
              tone={over ? "crit" : h >= b.data.otHours - 4 ? "warn" : "ok"}
            />
            <span className="text-[var(--hive-text-muted)]">
              {h} h this week{over && <b className="text-[var(--hive-danger)]"> · overtime</b>}
            </span>
          </Head>
        ),
        shiftsOn: (d) => on(mine.filter(inPlace), d),
        extrasOn: (d) => [
          ...off
            .filter((t) => t.start_date <= d && d <= t.end_date)
            .map((t, i) => (
              <OffChip
                key={`off${i}`}
                title={t.status === "approved" ? "Off" : "Off?"}
                sub={t.status === "approved" ? "Time off approved" : "Request waiting"}
              />
            )),
          ...(avail ? availabilityChips(avail, d) : []).map((c) => (
            <OffChip key={c.title} title={c.title} sub={c.sub} />
          )),
        ],
        addAt: (d) => newDraft(b, { day: d, staffId: p.id, lock: true }),
        dropPatch: { staff_id: p.id },
      };
    }),
  ];
}

export function buildRows(
  b: Board,
  view: View,
  filter: FilterKey,
  outlook: OutlookRow[],
): BoardRow[] {
  // Cancelled shifts stay on the board, greyed (they're kept on record).
  const live = b.shifts;
  if (view === "homes") return homeRows(b, filter, live);
  if (view === "staff") return staffRows(b, filter, live);
  return clientRows(b, filter, live, b.days, outlook);
}
