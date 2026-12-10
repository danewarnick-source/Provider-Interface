// The Clients view's rows: one per client with a 1056 code active in the days
// shown, with a meter per hourly code. Host home clients say "With host · Not
// scheduled" each day, or on a day their host is away (B7b) "Host away · no
// coverage / coverage open" (opens Needs you) or "covered / staying
// elsewhere" (day-extras.tsx). A host home's coverage shifts (home shifts, no
// client) show as chips on its first resident's row, as in the demo; with
// scheduling edit the row has "Host away…" (the host away dialog).
import {
  clientName,
  clientPlace,
  codeActiveOn,
  inFilter,
  shiftsOnDay as on,
  type BoardShift,
  type FilterKey,
} from "@/lib/scheduler/board-model";
import { homeKind } from "@/lib/homes/home-kind";
import { isCoverageShift } from "@/lib/scheduler/host-away";
import type { OutlookRow } from "@/lib/scheduler/auth-outlook-load";
import type { Board } from "./board-context";
import type { BoardRow } from "./board-rows";
import { newDraft } from "./add-draft";
import { CodeTag, Head, Meter } from "./board-ui";
import { HostAwayDay, OffChip } from "./day-extras";

export function clientRows(
  b: Board,
  filter: FilterKey,
  live: BoardShift[],
  days: string[],
  outlook: OutlookRow[],
): BoardRow[] {
  const codesOf = (id: string) =>
    b.data.codes.filter((c) => c.client_id === id && days.some((d) => codeActiveOn(c, d)));
  const byName = [...b.data.clients].sort((x, y) => clientName(x).localeCompare(clientName(y)));
  return byName
    .filter((c) => codesOf(c.id).length && inFilter(filter, clientPlace(c, b.teams)))
    .map((c): BoardRow => {
      const codes = [...new Set(codesOf(c.id).map((x) => x.service_code.toUpperCase()))];
      const home = c.team_id ? b.teams.get(c.team_id) : undefined;
      const hostHome = home && homeKind(home.team_type) === "host_home" ? home : undefined;
      const host = codes.includes("HHS") || !!hostHome;
      const firstResident = hostHome && byName.find((x) => x.team_id === hostHome.id)?.id === c.id;
      const mine = live.filter(
        (s) =>
          s.client_id === c.id ||
          (firstResident && !s.client_id && s.team_id === hostHome.id && isCoverageShift(s)),
      );
      const rows = outlook.filter((o) => o.clientId === c.id);
      const scheduled = codes.find((x) => !["HHS", "PPS", "RHS"].includes(x));
      const sub = host ? (
        <>
          <CodeTag code="HHS" /> · lives with {home?.team_name ?? "a host"}
        </>
      ) : (
        codes.join(" · ")
      );
      return {
        key: `client:${c.id}`,
        head: (
          <Head title={clientName(c)} sub={sub}>
            {rows.map((o) => (
              <div key={o.code}>
                {o.unit === "h" && (
                  <Meter
                    pct={(o.outlook.used / (o.authorized || 1)) * 100}
                    tone={
                      o.outlook.left < 0
                        ? "crit"
                        : o.outlook.used > o.authorized * 0.9
                          ? "warn"
                          : "ok"
                    }
                  />
                )}
                <span className="tabular-nums text-[var(--hive-text-muted)]">
                  {o.code}: {o.outlook.used} of {o.authorized} {o.unit} this plan year
                </span>
              </div>
            ))}
            {hostHome && b.canEdit && (
              <button
                type="button"
                className="min-h-11 font-semibold text-[var(--hive-info)] hover:underline"
                onClick={() => b.open({ kind: "hostAway", teamId: hostHome.id })}
              >
                Host away…
              </button>
            )}
          </Head>
        ),
        shiftsOn: (d) => on(mine, d),
        extrasOn: hostHome
          ? (d) => <HostAwayDay b={b} home={hostHome} day={d} />
          : host
            ? () => <OffChip title="With host" sub="Not scheduled" />
            : undefined,
        addAt: scheduled
          ? (d) => newDraft(b, { day: d, placeKey: `client:${c.id}:${scheduled}` })
          : undefined,
      };
    });
}
