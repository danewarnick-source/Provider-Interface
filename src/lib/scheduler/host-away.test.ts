// Host away (B7b): which time off counts, the per-day status, the coverage
// shifts planned (two HHS home shifts a day, Denver times) and the coverage
// shifts left outside changed dates.
import test from "node:test";
import assert from "node:assert/strict";
import {
  awayHomes,
  awayStateOn,
  coverageOutside,
  hostAwayStatus,
  isCoverageShift,
  planCoverageShifts,
  type AwayShift,
  type AwayTimeOff,
} from "./host-away.ts";

const home = { id: "h1", team_type: "host_home", manager_id: "host" };
const off: AwayTimeOff = {
  id: "t1",
  staff_id: "host",
  start_date: "2026-12-11",
  end_date: "2026-12-12",
  status: "approved",
  coverage: null,
};
// Dec 11 8a Denver = 15:00Z; 8p = 03:00Z next day.
const cover = (id: string, startsAt: string, staff: string | null, status = "open"): AwayShift => ({
  id,
  team_id: "h1",
  staff_id: staff,
  starts_at: startsAt,
  status,
  notes: "Host away coverage",
});

test("only approved time off for a host home's lead is host away", () => {
  const rhs = { id: "r1", team_type: "rhs_home", manager_id: "host" };
  assert.deepEqual(awayHomes(off, [home, rhs]), [home]);
  assert.deepEqual(awayHomes({ ...off, status: "pending" }, [home]), []);
  assert.deepEqual(awayHomes({ ...off, staff_id: "someone" }, [home]), []);
});

test("status per day: none, open, covered; elsewhere wins; no residents → nothing", () => {
  const shifts = [
    cover("a", "2026-12-11T15:00:00.000Z", "s1"),
    cover("b", "2026-12-12T03:00:00.000Z", "s2"),
    cover("c", "2026-12-12T15:00:00.000Z", null),
    cover("x", "2026-12-12T03:00:00.000Z", null, "cancelled"),
    { ...cover("y", "2026-12-12T15:00:00.000Z", null), notes: "Ordinary visit" },
  ];
  const days = hostAwayStatus(off, ["c1"], shifts);
  assert.deepEqual(
    days.map((d) => [d.day, d.state]),
    [
      ["2026-12-11", "covered"],
      ["2026-12-12", "open"],
    ],
  );
  assert.deepEqual(days[0]!.filled, ["a", "b"]);
  assert.deepEqual(days[1]!.open, ["c"]);
  assert.equal(hostAwayStatus(off, ["c1"], [])[0]!.state, "none");
  assert.equal(
    hostAwayStatus({ ...off, coverage: "elsewhere" }, ["c1"], shifts)[1]!.state,
    "elsewhere",
  );
  assert.deepEqual(hostAwayStatus(off, [], shifts), []);
});

test("a client cell's state on one day", () => {
  const shifts = [cover("a", "2026-12-11T15:00:00.000Z", null)];
  assert.equal(awayStateOn("2026-12-11", home, [off], ["c1"], shifts), "open");
  assert.equal(awayStateOn("2026-12-12", home, [off], ["c1"], shifts), "none");
  assert.equal(awayStateOn("2026-12-13", home, [off], ["c1"], shifts), null);
});

test("coverage plan: two open HHS home shifts per day, 8a–8p and 8p–8a Denver, marked", () => {
  const rows = planCoverageShifts(["2026-12-11", "2026-12-12"], home);
  assert.equal(rows.length, 4);
  assert.deepEqual(
    rows.map((r) => [r.starts_at, r.ends_at]),
    [
      ["2026-12-11T15:00:00.000Z", "2026-12-12T03:00:00.000Z"],
      ["2026-12-12T03:00:00.000Z", "2026-12-12T15:00:00.000Z"],
      ["2026-12-12T15:00:00.000Z", "2026-12-13T03:00:00.000Z"],
      ["2026-12-13T03:00:00.000Z", "2026-12-13T15:00:00.000Z"],
    ],
  );
  for (const r of rows) {
    assert.equal(r.team_id, "h1");
    assert.equal(r.client_id, null);
    assert.equal(r.staff_id, null);
    assert.equal(r.service_code, "HHS");
    assert.equal(r.status, "open");
    assert.ok(isCoverageShift(r));
  }
});

test("coverage outside changed dates: live, from today, on no away day", () => {
  const shorter = { ...off, end_date: "2026-12-11" };
  const shifts = [
    cover("in", "2026-12-11T15:00:00.000Z", "s1"),
    cover("out", "2026-12-12T15:00:00.000Z", null),
    cover("gone", "2026-12-12T03:00:00.000Z", null, "cancelled"),
    cover("past", "2026-12-01T15:00:00.000Z", null),
  ];
  assert.deepEqual(
    coverageOutside(home, [shorter], shifts, "2026-12-10").map((s) => s.id),
    ["out"],
  );
  assert.deepEqual(
    coverageOutside(home, [], shifts, "2026-12-10").map((s) => s.id),
    ["in", "out"],
  );
});
