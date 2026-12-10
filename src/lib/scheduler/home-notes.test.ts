import assert from "node:assert/strict";
import { test } from "node:test";
import {
  absenceFields,
  boxKey,
  clockOutBlockers,
  clockOutRefusal,
  groupProblem,
  homeClockInProblem,
  isHomeShift,
  logDateFor,
  residentReadiness,
  withDrafts,
  type EntryKind,
} from "./home-notes.ts";
import {
  historyLines,
  notesOverrides,
  overrideAskedEntry,
  overrideGivenEntry,
  overridesWaiting,
} from "./punch-history.ts";
import { DEFAULT_NOTE_MIN_WORDS, noteMinimumProblem, noteMinWordsOf } from "../note-minimum.ts";

const words = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`).join(" ");
const e = (entry_kind: EntryKind, narrative: string, client_id = "riley") => ({
  client_id,
  entry_kind,
  narrative,
});

test("Riley's section with 12 of 20 words is not ready", () => {
  const r = residentReadiness([e("other", words(12))], 20);
  assert.deepEqual(r, { ok: false, words: 12, label: "12 of 20 words", problem: "short" });
});

test("goal and other boxes add up to the minimum", () => {
  const r = residentReadiness([e("goal", words(8)), e("other", words(12))], 20);
  assert.equal(r.ok, true);
  assert.equal(r.label, "✓ 20 words");
});

test("a picked goal with an empty box blocks even with enough words", () => {
  const r = residentReadiness([e("goal", "  "), e("other", words(30))], 20);
  assert.equal(r.ok, false);
  assert.equal(r.problem, "empty_goal");
  assert.equal(residentReadiness([e("other", words(30))], 20).ok, true, "unpicked: fine");
});

test("a group activity covers a resident; its words count too", () => {
  assert.equal(residentReadiness([e("group", words(5))], 20).label, "Covered by a group activity");
  assert.equal(
    residentReadiness([e("group", words(15)), e("other", words(5))], 20).label,
    "✓ 20 words",
  );
});

test("I didn't support, then an override, clear the resident", () => {
  const skip = residentReadiness([e("not_supported", "Asleep my whole shift")], 20);
  assert.equal(skip.ok, true);
  assert.equal(skip.label, "Didn't support: Asleep my whole shift");
  assert.equal(skip.words, 0, "the reason is not note words");
  assert.equal(residentReadiness([], 20, "asked").label, "Override asked");
  assert.equal(residentReadiness([], 20, "given").label, "Supervisor override");
  assert.equal(
    residentReadiness([e("goal", "")], 20, "given").ok,
    false,
    "an empty goal box still blocks",
  );
});

test("changing the minimum to 30 changes the check", () => {
  assert.equal(residentReadiness([e("other", words(25))], 20).ok, true);
  assert.equal(residentReadiness([e("other", words(25))], 30).ok, false);
});

test("clock-out blockers list only residents with something open, and the refusal names them", () => {
  const residents = [
    { id: "riley", name: "Riley Hart" },
    { id: "sam", name: "Sam Ortiz" },
    { id: "jo", name: "Jo Park" },
  ];
  const entries = [e("other", words(12), "riley"), e("other", words(25), "sam")];
  const blockers = clockOutBlockers(residents, entries, 20, new Map([["jo", "asked" as const]]));
  assert.deepEqual(
    blockers.map((b) => b.id),
    ["riley"],
  );
  assert.equal(
    clockOutRefusal(blockers),
    "Before you clock out: Riley (12 of 20 words). Write more, say you didn't support them, or ask for an override.",
  );
  assert.equal(clockOutRefusal([]), null);
});

test("entries after midnight file to the next day (Denver)", () => {
  assert.equal(logDateFor(new Date("2026-12-11T06:59:00Z")), "2026-12-10"); // 11:59p MST
  assert.equal(logDateFor(new Date("2026-12-11T07:10:00Z")), "2026-12-11"); // 12:10a MST
});

test("absence chips map to the absence table's reasons", () => {
  assert.deepEqual(absenceFields("In the hospital", ""), {
    reason: "hospital",
    notes: "In the hospital",
  });
  assert.deepEqual(absenceFields("Vacation or trip", "St. George"), {
    reason: "vacation",
    notes: "Vacation or trip: St. George",
  });
  assert.deepEqual(absenceFields("Sick", ""), { reason: "other", notes: "Sick" });
  assert.ok("problem" in absenceFields("Other", " "));
  assert.ok("problem" in absenceFields("Gone fishing", ""));
});

test("a group activity needs two people and the minimum", () => {
  assert.match(groupProblem(words(25), ["riley"], 20)!, /two or more/);
  assert.match(groupProblem(words(10), ["riley", "sam"], 20)!, /10 of 20 words/);
  assert.equal(groupProblem(words(20), ["riley", "sam"], 20), null);
});

test("home-shift clock-in: own, published, inside the window, nothing open", () => {
  const s = {
    staff_id: "sara",
    team_id: "maple",
    client_id: null,
    starts_at: "2026-12-10T22:00:00Z",
    ends_at: "2026-12-11T06:00:00Z",
    status: "scheduled",
    published: true,
  };
  const at = (iso: string) => new Date(iso);
  assert.equal(homeClockInProblem(s, "sara", at("2026-12-10T21:35:00Z"), false), null);
  assert.match(homeClockInProblem(s, "sara", at("2026-12-10T21:00:00Z"), false)!, /opens at/);
  assert.match(homeClockInProblem(s, "sara", at("2026-12-11T06:00:00Z"), false)!, /has ended/);
  assert.match(
    homeClockInProblem(s, "kai", at("2026-12-10T22:00:00Z"), false)!,
    /isn't your shift/,
  );
  assert.match(
    homeClockInProblem(s, "sara", at("2026-12-10T22:00:00Z"), true)!,
    /still clocked in/,
  );
  assert.match(
    homeClockInProblem({ ...s, published: false }, "sara", at("2026-12-10T22:00:00Z"), false)!,
    /isn't on your schedule/,
  );
  assert.match(
    homeClockInProblem({ ...s, client_id: "riley" }, "sara", at("2026-12-10T22:00:00Z"), false)!,
    /with a client/,
  );
  assert.equal(isHomeShift(s), true);
});

test("override history: asked, then given, worded for the Time drawer", () => {
  const log = [
    overrideAskedEntry({
      by: "sara",
      at: "2026-12-10T23:00:00Z",
      clientId: "riley",
      clientName: "Riley H.",
    }),
    overrideAskedEntry({
      by: "sara",
      at: "2026-12-10T23:00:00Z",
      clientId: "jo",
      clientName: "Jo P.",
    }),
  ];
  assert.deepEqual(overridesWaiting(log), [
    { clientId: "riley", clientName: "Riley H." },
    { clientId: "jo", clientName: "Jo P." },
  ]);
  log.push(
    overrideGivenEntry({
      by: "rosa",
      byName: "Rosa Martinez",
      at: "2026-12-11T15:00:00Z",
      clientId: "riley",
      clientName: "Riley H.",
      reason: "Riley was at his mom's all evening",
    }),
  );
  assert.deepEqual(overridesWaiting(log), [{ clientId: "jo", clientName: "Jo P." }]);
  assert.equal(notesOverrides(log).get("riley"), "given");
  assert.equal(notesOverrides(log).get("jo"), "asked");
  const lines = historyLines(log, () => "Sara Lund").map((l) => l.text);
  assert.equal(
    lines[0],
    "Sara Lund asked for a supervisor override on Riley H.'s notes, which were under the minimum at clock-out.",
  );
  assert.equal(
    lines[2],
    "Rosa Martinez gave a supervisor override on Riley H.'s notes. Reason: “Riley was at his mom's all evening”.",
  );
});

test("note minimum: at least 5, default 20", () => {
  assert.match(noteMinimumProblem(4)!, /at least 5/);
  assert.equal(noteMinimumProblem(5), null);
  assert.match(noteMinimumProblem(12.5)!, /whole number/);
  assert.equal(noteMinWordsOf(null), DEFAULT_NOTE_MIN_WORDS);
  assert.equal(noteMinWordsOf({ note_min_words: 30 }), 30);
});

test("typed text counts before it saves; a new Other box counts too", () => {
  const saved = [
    { client_id: "riley", entry_kind: "goal" as const, goal_id: "g1", narrative: "" },
    { client_id: "riley", entry_kind: "other" as const, goal_id: null, narrative: "old" },
  ];
  const shown = withDrafts(saved, {
    [boxKey("riley", "goal", "g1")]: words(8),
    [boxKey("sam", "other")]: words(3),
    [boxKey("jo", "other")]: "  ",
  });
  assert.equal(shown.length, 3);
  assert.equal(shown[0]!.narrative, words(8));
  assert.equal(shown[1]!.narrative, "old");
  assert.deepEqual(shown[2], {
    client_id: "sam",
    entry_kind: "other",
    goal_id: null,
    narrative: words(3),
  });
});
