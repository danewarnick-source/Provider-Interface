// Needs you "Host away" rows (B7b): no coverage yet → Add coverage shifts or
// They'll stay somewhere else; coverage open → "N of M filled" + Find staff;
// all covered or staying elsewhere → no row; coverage outside changed dates →
// Cancel these.
import test from "node:test";
import assert from "node:assert/strict";
import type { AwayShift } from "./host-away.ts";
import { hostAwayRows, type HostAwayInput } from "./needs-host-away.ts";

const now = new Date("2026-12-10T19:00:00Z"); // Thu Dec 10, noon Denver
const off = {
  id: "t1",
  staff_id: "host",
  start_date: "2026-12-11",
  end_date: "2026-12-12",
  status: "approved",
  coverage: null,
  note: "Family wedding",
};
const cover = (id: string, startsAt: string, staff: string | null, status = "open"): AwayShift => ({
  id,
  team_id: "h1",
  staff_id: staff,
  starts_at: startsAt,
  status,
  notes: "Host away coverage",
});
const input = (over: Partial<HostAwayInput> = {}): HostAwayInput => ({
  now,
  timeOff: [off],
  hostHomes: [{ id: "h1", team_type: "host_home", manager_id: "host" }],
  coverageShifts: [],
  teams: new Map([["h1", { name: "Ruiz Host Home" }]]),
  clients: new Map([
    ["c1", { name: "Elena Vargas", team_id: "h1" }],
    ["c2", { name: "Marcus Dean", team_id: "h1" }],
    ["c3", { name: "Lives Elsewhere", team_id: "h2" }],
  ]),
  staff: new Map([["host", { name: "Tom Ruiz" }]]),
  ...over,
});
const FRI_8A = "2026-12-11T15:00:00.000Z";
const FRI_8P = "2026-12-12T03:00:00.000Z";

test("no coverage yet: red, names the host, days and residents; both fixes offered", () => {
  const [row, ...rest] = hostAwayRows(input());
  assert.equal(rest.length, 0);
  assert.equal(row!.kind, "host_away");
  assert.equal(row!.level, "crit");
  assert.equal(row!.title, "Tom Ruiz away Fri Dec 11 – Sat Dec 12 · Elena Vargas, Marcus Dean");
  assert.equal(row!.why, "Family wedding. No coverage yet. They can't be left alone.");
  assert.equal(row!.refId, "t1");
  assert.deepEqual(row!.hostAway, { teamId: "h1", addShifts: true, elsewhere: true, cancel: [] });
});

test("coverage open: N of M filled, Find staff on the first open one, days without any named", () => {
  const [row] = hostAwayRows(
    input({ coverageShifts: [cover("a", FRI_8A, "s1"), cover("b", FRI_8P, null)] }),
  );
  assert.equal(
    row!.why,
    "Family wedding. 1 of 2 coverage shifts filled. Sat Dec 12 has no coverage.",
  );
  assert.equal(row!.shiftId, "b");
  assert.deepEqual(row!.hostAway, { teamId: "h1", addShifts: true, elsewhere: false, cancel: [] });
});

test("every day covered, staying elsewhere, pending, or not a host's time off: no row", () => {
  const all = [
    cover("a", FRI_8A, "s1"),
    cover("b", FRI_8P, "s2"),
    cover("c", "2026-12-12T15:00:00.000Z", "s1"),
  ];
  assert.equal(hostAwayRows(input({ coverageShifts: all })).length, 0);
  assert.equal(hostAwayRows(input({ timeOff: [{ ...off, coverage: "elsewhere" }] })).length, 0);
  assert.equal(hostAwayRows(input({ timeOff: [{ ...off, status: "pending" }] })).length, 0);
  assert.equal(hostAwayRows(input({ timeOff: [{ ...off, staff_id: "other" }] })).length, 0);
});

test("one resident: named by first name", () => {
  const [row] = hostAwayRows(
    input({ clients: new Map([["c1", { name: "Elena Vargas", team_id: "h1" }]]) }),
  );
  assert.equal(row!.why, "Family wedding. No coverage yet. Elena can't be left alone.");
});

test("coverage outside the away days after the dates changed: Cancel these", () => {
  const shorter = { ...off, end_date: "2026-12-11" };
  const rows = hostAwayRows(
    input({
      timeOff: [shorter],
      coverageShifts: [
        cover("a", FRI_8A, "s1"),
        cover("b", FRI_8P, "s2"),
        cover("c", "2026-12-12T15:00:00.000Z", null),
        cover("d", "2026-12-13T03:00:00.000Z", null),
      ],
    }),
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.title, "Ruiz Host Home · 2 coverage shifts outside the host's away days");
  assert.equal(rows[0]!.why, "The host's away days changed. Sat Dec 12 no longer needs coverage.");
  assert.deepEqual(rows[0]!.hostAway!.cancel, ["c", "d"]);
});
