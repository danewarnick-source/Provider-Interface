// B13: giving away a whole shift or its start / end, and the lead's split.
import test from "node:test";
import assert from "node:assert/strict";
import {
  canGiveAway,
  giveAwayProblem,
  giveChoices,
  giveHint,
  givenPart,
  isWhole,
  partLabel,
  splitShift,
} from "./give-away.ts";

// Tue Dec 15, 2026, 3p–11p Denver (MST = UTC−7).
const S = { starts_at: "2026-12-15T22:00:00.000Z", ends_at: "2026-12-16T06:00:00.000Z" };
const SEVEN = "2026-12-16T02:00:00.000Z";
const BEFORE = new Date("2026-12-14T12:00:00.000Z");

test("hidden once the shift starts, or when it's cancelled", () => {
  assert.ok(canGiveAway(S, BEFORE));
  assert.ok(!canGiveAway(S, new Date(S.starts_at)));
  assert.ok(!canGiveAway({ ...S, status: "cancelled" }, BEFORE));
});

test("choices are the whole hours inside the shift", () => {
  const c = giveChoices(S);
  assert.equal(c.length, 7);
  assert.equal(c[0], "2026-12-15T23:00:00.000Z");
  assert.equal(c.at(-1), "2026-12-16T05:00:00.000Z");
});

test("'I can stay until 7p' gives 7p to the end; 'I can start at 7p' gives the start to 7p", () => {
  assert.deepEqual(givenPart(S, "until", SEVEN), { starts_at: SEVEN, ends_at: S.ends_at });
  assert.deepEqual(givenPart(S, "from", SEVEN), { starts_at: S.starts_at, ends_at: SEVEN });
  assert.equal(givenPart(S, "whole", SEVEN), null);
});

test("a part must be at the start or end, inside the shift, and not started", () => {
  assert.equal(giveAwayProblem(S, null, BEFORE), null);
  assert.equal(giveAwayProblem(S, givenPart(S, "until", SEVEN), BEFORE), null);
  assert.match(
    giveAwayProblem(S, { starts_at: "2026-12-16T00:00:00.000Z", ends_at: SEVEN }, BEFORE) ?? "",
    /not the middle/,
  );
  assert.match(
    giveAwayProblem(S, { starts_at: SEVEN, ends_at: "2026-12-16T07:00:00.000Z" }, BEFORE) ?? "",
    /inside the shift/,
  );
  assert.match(giveAwayProblem(S, null, new Date(S.starts_at)) ?? "", /already started/);
  assert.ok(isWhole(S, { ...S }));
});

test("the split leaves them 3p–7p and makes 7p–11p the open part", () => {
  const split = splitShift(S, givenPart(S, "until", SEVEN));
  assert.deepEqual(split, {
    kept: { starts_at: S.starts_at, ends_at: SEVEN },
    given: { starts_at: SEVEN, ends_at: S.ends_at },
  });
  const early = splitShift(S, givenPart(S, "from", SEVEN));
  assert.deepEqual(early?.kept, { starts_at: SEVEN, ends_at: S.ends_at });
  assert.equal(splitShift(S, null), null);
  assert.equal(partLabel(S, givenPart(S, "until", SEVEN)), "7p–11p");
  assert.equal(partLabel(S, null), "the whole shift");
  assert.equal(
    giveHint(S, givenPart(S, "until", SEVEN)),
    "Someone else takes 7p–11p. You keep 3p–7p.",
  );
});
