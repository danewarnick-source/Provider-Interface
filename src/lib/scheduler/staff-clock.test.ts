import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  SCHEDULE_NON_CLIENT_CLOCK_IN_TITLE,
  SCHEDULE_NON_CLIENT_HELPER,
  SCHEDULE_NON_CLIENT_SECTION,
  scheduleNonClientClockInAllowed,
} from "./staff-clock.ts";

describe("schedule non-client extra clock", () => {
  it("cannot start another punch while one is open", () => {
    assert.equal(scheduleNonClientClockInAllowed(true), false);
    assert.equal(scheduleNonClientClockInAllowed(false), true);
  });

  it("locked staff copy", () => {
    assert.equal(SCHEDULE_NON_CLIENT_SECTION, "Not with a client");
    assert.equal(SCHEDULE_NON_CLIENT_CLOCK_IN_TITLE, "Clock in");
    assert.equal(
      SCHEDULE_NON_CLIENT_HELPER,
      "Working, but not at a client's home.",
    );
  });
});
