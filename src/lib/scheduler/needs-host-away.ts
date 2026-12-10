// Needs you "Host away" rows (B7b). One row per host away period (approved
// time off for a host home's lead, host-away.ts) that still has a day from
// today on with no coverage or an open coverage shift, red and first. With no
// coverage set up the row offers Add coverage shifts and They'll stay
// somewhere else; once coverage shifts exist it says "N of M coverage shifts
// filled" with Find staff (and Add coverage shifts again for days still
// without any). A second kind of row lists coverage shifts left outside the
// host's away days after the dates changed, with Cancel these. Pure;
// buildNeeds (needs-list.ts) adds them. Office screen only: rows name clients.
import { dayText } from "./coverage.ts";
import {
  awayHomes,
  coverageOutside,
  hostAwayStatus,
  type AwayHome,
  type AwayShift,
  type AwayTimeOff,
} from "./host-away.ts";
import type { NeedItem } from "./needs-items.ts";
import { first } from "./needs-rows.ts";
import { dayKey, parseLocalDate } from "./time.ts";

export type HostAwayInput = {
  now: Date;
  timeOff: ReadonlyArray<Omit<AwayTimeOff, "coverage"> & { coverage?: string | null }>;
  /** Host homes (teams with team_type host_home), with their lead. */
  hostHomes?: readonly AwayHome[];
  /** Coverage shifts at host homes from today on (any status). */
  coverageShifts?: readonly AwayShift[];
  teams: ReadonlyMap<string, { name: string }>;
  clients: ReadonlyMap<string, { name: string; team_id: string | null }>;
  staff: ReadonlyMap<string, { name: string }>;
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const range = (a: string, b: string) => (a === b ? dayText(a) : `${dayText(a)} – ${dayText(b)}`);

export function hostAwayRows(i: HostAwayInput): NeedItem[] {
  const today = dayKey(i.now);
  const homes = i.hostHomes ?? [];
  const shifts = i.coverageShifts ?? [];
  const timeOff = i.timeOff.map((t) => ({ ...t, coverage: t.coverage ?? null }));
  const out: NeedItem[] = [];

  for (const t of timeOff) {
    if (t.end_date < today) continue;
    for (const home of awayHomes(t, homes)) {
      const residents = [...i.clients].filter(([, c]) => c.team_id === home.id);
      const days = hostAwayStatus(
        t,
        residents.map(([id]) => id),
        shifts.filter((s) => s.team_id === home.id),
      ).filter((d) => d.day >= today);
      const none = days.filter((d) => d.state === "none");
      const open = days.flatMap((d) => d.open);
      if (!none.length && !open.length) continue;
      const filled = days.reduce((n, d) => n + d.filled.length, 0);
      const names = residents.map(([, c]) => c.name);
      const host = i.staff.get(t.staff_id)?.name ?? "The host";
      const noShifts = !filled && !open.length;
      const why = noShifts
        ? `No coverage yet. ${names.length === 1 ? first(names[0]!) : "They"} can't be left alone.`
        : `${filled} of ${filled + open.length} coverage shifts filled.${
            none.length
              ? ` ${none.map((d) => dayText(d.day)).join(", ")} ${none.length > 1 ? "have" : "has"} no coverage.`
              : ""
          }`;
      const firstDay = none[0]?.day ?? days.find((d) => d.open.length)?.day ?? today;
      out.push({
        key: `host_away:${t.id}:${home.id}`,
        kind: "host_away",
        level: "crit",
        tier: 0,
        at: parseLocalDate(firstDay).toISOString(),
        title: `${host} away ${range(t.start_date, t.end_date)} · ${names.join(", ")}`,
        why: `${t.note?.trim() ? `${t.note.trim()}. ` : ""}${why}`,
        shiftId: open[0],
        refId: t.id,
        hostAway: {
          teamId: home.id,
          addShifts: none.length > 0,
          elsewhere: noShifts && t.coverage !== "shifts",
          cancel: [],
        },
      });
    }
  }

  for (const home of homes) {
    const extra = coverageOutside(home, timeOff, shifts, today).sort((a, b) =>
      a.starts_at.localeCompare(b.starts_at),
    );
    if (!extra.length) continue;
    const days = [...new Set(extra.map((s) => dayText(dayKey(s.starts_at))))];
    out.push({
      key: `host_away_extra:${home.id}`,
      kind: "host_away",
      level: "warn",
      tier: 0,
      at: extra[0]!.starts_at,
      title: `${i.teams.get(home.id)?.name ?? "Host home"} · ${plural(extra.length, "coverage shift")} outside the host's away days`,
      why: `The host's away days changed. ${days.join(", ")} no longer ${days.length > 1 ? "need" : "needs"} coverage.`,
      hostAway: {
        teamId: home.id,
        addShifts: false,
        elsewhere: false,
        cancel: extra.map((s) => s.id),
      },
    });
  }
  return out;
}
