import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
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

describe("Request time off dialog", () => {
  const src = readFileSync(
    fileURLToPath(new URL("../../components/scheduler/shared/request-time-off-dialog.tsx", import.meta.url)),
    "utf8",
  );

  it("shows the existing form and does not auto-open the calendar", () => {
    assert.match(src, /Start date/);
    assert.match(src, /End date/);
    assert.match(src, /Note \(optional\)/);
    assert.match(src, /onOpenAutoFocus/);
    assert.match(src, /e\.preventDefault\(\)/);
    assert.match(src, /type=\{armed \? "date" : "text"\}/);
    assert.match(src, /Tap to choose/);
    assert.doesNotMatch(src, /autoFocus=\{true\}/);
    assert.doesNotMatch(src, /partial-day|urgency|manager picker|hours balance/i);
  });
});
