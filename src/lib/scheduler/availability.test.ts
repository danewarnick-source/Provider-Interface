// B13: a team member's standing availability (days off, every other weekend,
// most hours a week), as the board and the rule engine read it.
import test from "node:test";
import assert from "node:assert/strict";
import {
  availabilityChips,
  availabilityOf,
  availabilityProblem,
  availabilitySummary,
  isOffWeekend,
  nextSaturday,
  NO_AVAILABILITY,
  overMaxLine,
  unavailableLine,
  unavailableReason,
} from "./availability.ts";

const TUE = "2026-12-15";
const SAT = "2026-12-19";

test("a marked weekday is unavailable every week, with its chip", () => {
  const a = { ...NO_AVAILABILITY, unavailableWeekdays: [2] };
  assert.equal(unavailableReason(a, TUE), "weekday");
  assert.equal(unavailableReason(a, "2026-12-22"), "weekday");
  assert.equal(unavailableReason(a, "2026-12-16"), null);
  assert.deepEqual(availabilityChips(a, TUE), [{ title: "Unavailable", sub: "Every Tue" }]);
  assert.equal(unavailableLine(a, TUE, "Ben"), "Ben marked Tuesdays unavailable");
});

test("every other weekend counts from its Saturday: that Saturday and Sunday, then 14 days on", () => {
  const a = { ...NO_AVAILABILITY, offWeekendStart: SAT };
  assert.ok(isOffWeekend(a, SAT));
  assert.ok(isOffWeekend(a, "2026-12-20"));
  assert.ok(!isOffWeekend(a, "2026-12-26"));
  assert.ok(!isOffWeekend(a, "2026-12-27"));
  assert.ok(isOffWeekend(a, "2027-01-02"));
  assert.ok(isOffWeekend(a, "2027-01-03"));
  assert.ok(!isOffWeekend(a, "2026-12-05"), "not before it starts");
  assert.ok(!isOffWeekend(a, "2026-12-21"), "a Monday is never a weekend");
  assert.deepEqual(availabilityChips(a, SAT), [
    { title: "Off weekend", sub: "Every other weekend" },
  ]);
  assert.match(unavailableLine(a, "2026-12-20", "Ben") ?? "", /weekend off/);
});

test("max hours warns only past the number", () => {
  const a = { ...NO_AVAILABILITY, maxHoursWeek: 32 };
  assert.equal(overMaxLine(a, 32, "Ben"), null);
  assert.equal(overMaxLine(a, 36.5, "Ben"), "Ben asked for at most 32 h a week; this makes 36.5 h");
  assert.equal(overMaxLine(NO_AVAILABILITY, 80, "Ben"), null);
});

test("the row reads clean: duplicate or bad weekdays dropped, numeric max", () => {
  const a = availabilityOf({
    unavailable_weekdays: [2, 2, 9, 0],
    off_weekend_start: null,
    max_hours_week: "32.00",
  });
  assert.deepEqual(a.unavailableWeekdays, [0, 2]);
  assert.equal(a.maxHoursWeek, 32);
});

test("the editor's checks, next Saturday and the summary", () => {
  assert.equal(
    availabilityProblem({ ...NO_AVAILABILITY, offWeekendStart: TUE }),
    "Off weekends start on a Saturday.",
  );
  assert.equal(
    availabilityProblem({ ...NO_AVAILABILITY, maxHoursWeek: 0 }),
    "Most hours a week is between 1 and 168.",
  );
  assert.equal(
    availabilityProblem({ ...NO_AVAILABILITY, unavailableWeekdays: [0, 1, 2, 3, 4, 5, 6] }),
    "Leave at least one day you can work.",
  );
  assert.equal(
    availabilityProblem({ unavailableWeekdays: [2], offWeekendStart: SAT, maxHoursWeek: 40 }),
    null,
  );
  assert.equal(nextSaturday(TUE), SAT);
  assert.equal(nextSaturday(SAT), SAT);
  assert.equal(
    availabilitySummary({ unavailableWeekdays: [2, 4], offWeekendStart: SAT, maxHoursWeek: 32 }),
    "Off every Tue, Thu · every other weekend off · up to 32 h a week",
  );
  assert.equal(availabilitySummary(NO_AVAILABILITY), "Any day, no hours limit");
});
