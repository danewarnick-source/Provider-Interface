import test from "node:test";
import assert from "node:assert/strict";
import {
  addPassed,
  calloutReasonText,
  cardAlertLine,
  monthCells,
  othersOn,
  payEstimate,
  phoneTab,
  pickTodayShift,
  placeLine,
  readPassed,
  shiftButtons,
  toConfirm,
  type CoworkerShift,
  type MyShift,
} from "./phone.ts";

// Thu Dec 10 2026, 2:00p Denver (21:00Z).
const NOW = new Date("2026-12-10T21:00:00.000Z");

const mine = (id: string, o: Partial<MyShift> = {}): MyShift => ({
  id,
  client_id: "sam",
  team_id: null,
  service_code: "SLH",
  starts_at: "2026-12-10T22:00:00.000Z", // 3p
  ends_at: "2026-12-11T02:00:00.000Z", // 7p
  status: "published",
  published: true,
  confirmed_at: null,
  called_out: false,
  client_name: "Sam Rivers",
  home_name: null,
  is_host_home: false,
  ...o,
});

test("phoneTab defaults to Today", () => {
  assert.equal(phoneTab("open"), "open");
  assert.equal(phoneTab("schedule"), "schedule");
  assert.equal(phoneTab("requests"), "requests");
  assert.equal(phoneTab("me"), "me");
  assert.equal(phoneTab("other"), "today");
  assert.equal(phoneTab(undefined), "today");
});

test("placeLine names the home, the 1:1 client at a home, or the client", () => {
  assert.equal(
    placeLine({ team_id: "maple", home_name: "Maple House", client_name: null }),
    "Maple House",
  );
  assert.equal(
    placeLine({ team_id: "maple", home_name: "Maple House", client_name: "Sam Rivers" }),
    "Maple House · 1:1 with Sam",
  );
  assert.equal(
    placeLine({ team_id: null, home_name: "Maple House", client_name: "Sam Rivers" }),
    "Sam Rivers",
  );
});

test("Today shows the shift under way from 30 minutes before, else the next", () => {
  const later = mine("later", {
    starts_at: "2026-12-11T15:00:00.000Z",
    ends_at: "2026-12-11T23:00:00.000Z",
  });
  const soon = mine("soon", { starts_at: "2026-12-10T21:20:00.000Z" });
  assert.deepEqual(pickTodayShift([later, soon], NOW), { shift: soon, underWay: true });
  const at3 = mine("at3");
  assert.deepEqual(pickTodayShift([later, at3], NOW), { shift: at3, underWay: false });
  const done = mine("done", {
    starts_at: "2026-12-10T15:00:00.000Z",
    ends_at: "2026-12-10T21:00:00.000Z",
  });
  assert.equal(pickTodayShift([done], NOW), null);
  assert.equal(pickTodayShift([mine("x", { status: "cancelled" })], NOW), null);
});

test("shiftButtons: Confirm until confirmed; Clock in only in the window", () => {
  const s = mine("a");
  assert.deepEqual(shiftButtons(s, { now: NOW, clockedIn: false }), {
    confirm: true,
    clockIn: false,
    cantMakeIt: true,
    details: true,
  });
  const inWindow = new Date("2026-12-10T21:35:00.000Z");
  assert.equal(shiftButtons(s, { now: inWindow, clockedIn: false }).clockIn, true);
  assert.equal(shiftButtons(s, { now: inWindow, clockedIn: true }).clockIn, false);
  assert.equal(shiftButtons(s, { now: inWindow, clockedIn: true }).cantMakeIt, false);
  assert.equal(
    shiftButtons(mine("b", { confirmed_at: "x" }), { now: NOW, clockedIn: false }).confirm,
    false,
  );
  assert.equal(
    shiftButtons(mine("c", { published: false }), { now: NOW, clockedIn: false }).confirm,
    false,
  );
});

test("shiftButtons: a call-out hides Confirm, Clock in and Can't make it", () => {
  const b = shiftButtons(mine("a", { called_out: true }), {
    now: new Date("2026-12-10T21:45:00.000Z"),
    clockedIn: false,
  });
  assert.deepEqual(b, { confirm: false, clockIn: false, cantMakeIt: false, details: true });
});

test("shiftButtons: a home shift with no client gets Clock in and Details (B14)", () => {
  const b = shiftButtons(mine("h", { client_id: null, team_id: "maple" }), {
    now: new Date("2026-12-10T21:45:00.000Z"),
    clockedIn: false,
  });
  assert.equal(b.clockIn, true);
  assert.equal(b.details, true);
  assert.equal(b.confirm, true);
  const nowhere = shiftButtons(mine("n", { client_id: null, team_id: null }), {
    now: new Date("2026-12-10T21:45:00.000Z"),
    clockedIn: false,
  });
  assert.equal(nowhere.clockIn, false);
  assert.equal(nowhere.details, false);
});

test("toConfirm skips confirmed, past and called-out shifts", () => {
  const past = mine("past", {
    starts_at: "2026-12-09T15:00:00.000Z",
    ends_at: "2026-12-09T23:00:00.000Z",
  });
  const list = [
    mine("a"),
    mine("b", { confirmed_at: "x" }),
    past,
    mine("c", { called_out: true }),
    mine("d"),
  ];
  assert.deepEqual(toConfirm(list, NOW), ["a", "d"]);
});

test("othersOn: same home or client, overlapping, not back-to-back, first names only", () => {
  const me = {
    id: "m",
    staff_id: "me",
    team_id: "maple",
    client_id: null,
    starts_at: "2026-12-10T14:00:00.000Z",
    ends_at: "2026-12-10T22:00:00.000Z",
  };
  const row = (id: string, o: Partial<CoworkerShift>): CoworkerShift => ({
    id,
    staff_id: "theo",
    team_id: "maple",
    client_id: null,
    starts_at: "2026-12-10T18:00:00.000Z",
    ends_at: "2026-12-11T02:00:00.000Z",
    status: "published",
    published: true,
    ...o,
  });
  const got = othersOn(
    me,
    [
      row("1", {}),
      row("2", {
        staff_id: "ava",
        starts_at: "2026-12-10T22:00:00.000Z",
        ends_at: "2026-12-11T06:00:00.000Z",
      }),
      row("3", { staff_id: "ben", team_id: "cedar" }),
      row("4", { staff_id: "leo", published: false }),
      row("5", { staff_id: "kai", status: "cancelled" }),
      row("6", { staff_id: null }),
      row("7", { staff_id: "me" }),
      row("8", { staff_id: "nora", starts_at: "2026-12-10T13:00:00.000Z" }),
    ],
    { theo: "Theo Nguyen", nora: "Nora Fields" },
  );
  assert.deepEqual(got, [
    { firstName: "Nora", startsAt: "2026-12-10T13:00:00.000Z", endsAt: "2026-12-11T02:00:00.000Z" },
    { firstName: "Theo", startsAt: "2026-12-10T18:00:00.000Z", endsAt: "2026-12-11T02:00:00.000Z" },
  ]);
});

test("othersOn matches by client when the shift has no home", () => {
  const me = {
    id: "m",
    staff_id: "me",
    team_id: null,
    client_id: "sam",
    starts_at: "2026-12-10T14:00:00.000Z",
    ends_at: "2026-12-10T22:00:00.000Z",
  };
  const other: CoworkerShift = {
    id: "o",
    staff_id: "dev",
    team_id: null,
    client_id: "sam",
    starts_at: "2026-12-10T16:00:00.000Z",
    ends_at: "2026-12-10T20:00:00.000Z",
    status: "accepted",
    published: true,
  };
  assert.deepEqual(
    othersOn(me, [other], {}).map((x) => x.firstName),
    ["A coworker"],
  );
  assert.deepEqual(othersOn(me, [{ ...other, client_id: "riley" }], {}), []);
});

test("payEstimate is rate × hours, whole dollars, and omitted without a rate", () => {
  const s = { starts_at: "2026-12-10T14:00:00.000Z", ends_at: "2026-12-10T20:00:00.000Z" };
  assert.equal(payEstimate(16, s), 96);
  assert.equal(payEstimate(17.5, { ...s, ends_at: "2026-12-10T18:30:00.000Z" }), 79);
  assert.equal(payEstimate(null, s), null);
  assert.equal(payEstimate(0, s), null);
  assert.equal(payEstimate(Number.NaN, s), null);
});

test("calloutReasonText joins the chip and the note", () => {
  assert.equal(calloutReasonText("Sick", "  "), "Sick");
  assert.equal(calloutReasonText("Other", "Flat tire on I-15"), "Other: Flat tire on I-15");
});

test("cardAlertLine says when the card expires", () => {
  assert.equal(
    cardAlertLine({ label: "CPR", expiresOn: "2026-12-19" }, "2026-12-10"),
    "CPR expires Dec 19, 2026 · in 9 days",
  );
  assert.equal(
    cardAlertLine({ label: "CPR", expiresOn: "2026-12-11" }, "2026-12-10"),
    "CPR expires Dec 11, 2026 · tomorrow",
  );
  assert.equal(
    cardAlertLine({ label: "CPR", expiresOn: "2026-12-01" }, "2026-12-10"),
    "CPR expired Dec 1, 2026",
  );
});

test("monthCells starts day 1 on its weekday", () => {
  const cells = monthCells("2026-12-17");
  assert.deepEqual(cells.slice(0, 3), [null, null, "2026-12-01"]); // Dec 1 2026 is a Tuesday
  assert.equal(cells.at(-1), "2026-12-31");
  assert.equal(cells.length, 33);
});

test("Pass list lives in device storage and survives blocked storage", () => {
  const mem = new Map<string, string>();
  const store = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
  };
  assert.deepEqual(readPassed(store, "u"), []);
  addPassed(store, "u", "s1");
  assert.deepEqual(addPassed(store, "u", "s2"), ["s1", "s2"]);
  assert.deepEqual(readPassed(store, "u"), ["s1", "s2"]);
  assert.deepEqual(readPassed(store, "other"), []);
  const blocked = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
  };
  assert.deepEqual(readPassed(blocked, "u"), []);
  assert.deepEqual(addPassed(blocked, "u", "s1"), ["s1"]);
  mem.set("hive.openShifts.passed:u", "not json");
  assert.deepEqual(readPassed(store, "u"), []);
});
