// Scheduler › Time (B9): status pills, hours and totals, filter chips, the
// Denver datetime-local round trip, the punch checks and history in words.
import test from "node:test";
import assert from "node:assert/strict";
import { addedEntry, correctionEntry, historyLines, ruleNotes } from "./punch-history.ts";
import {
  fromDenverInput,
  matchesFilter,
  punchHours,
  punchPills,
  punchProblem,
  toDenverInput,
  totalHours,
  type TimePunch,
} from "./time-punches.ts";

const base: TimePunch = {
  id: "t1",
  staff_id: "s1",
  client_id: "c1",
  service_type_code: "SLH",
  scheduled_shift_id: "sh1",
  clock_in_timestamp: "2026-12-08T15:00:00.000Z", // 8:00a Denver
  clock_out_timestamp: "2026-12-08T23:00:00.000Z", // 4:00p
  corrected_clock_in: null,
  corrected_clock_out: null,
  review_status: "clean",
  review_note: null,
  reviewed_by: null,
  reviewed_at: null,
  edit_reason: null,
  edited_by: null,
  edited_at: null,
  edited_by_admin_name: null,
  is_edited_by_admin: false,
  shift_entry_type: "Client_Profile_Pass",
  override_reason: null,
  edit_audit_history_log: [],
};
const p = (patch: Partial<TimePunch>): TimePunch => ({ ...base, ...patch });
const NOW = new Date("2026-12-10T18:00:00.000Z");
const keys = (x: TimePunch, start: string | null = null, now = NOW) =>
  punchPills(x, start, now).map((k) => k.key);

test("a clean, closed punch on a shift is Approved only", () => {
  assert.deepEqual(keys(base, "2026-12-08T15:00:00.000Z"), ["approved"]);
});

test("a staff fix waiting is Fix waiting, never also missing", () => {
  assert.deepEqual(
    keys(
      p({
        review_status: "needs_review",
        clock_out_timestamp: null,
        corrected_clock_out: "2026-12-08T23:00:00.000Z",
      }),
    ),
    ["fix_waiting"],
  );
});

test("sent back shows Asked for more detail", () => {
  assert.deepEqual(keys(p({ review_status: "rejected", review_note: "Which day?" })), [
    "sent_back",
  ]);
});

test("an open punch today is On shift; one from days ago is Missing clock-out", () => {
  const now = new Date("2026-12-08T20:00:00.000Z");
  assert.deepEqual(keys(p({ clock_out_timestamp: null }), null, now).slice(0, 1), ["on_shift"]);
  assert.deepEqual(keys(p({ clock_out_timestamp: null })).slice(0, 1), ["missing_out"]);
});

test("an approved admin fix closes a missing clock-out", () => {
  const x = p({
    clock_out_timestamp: null,
    corrected_clock_in: base.clock_in_timestamp,
    corrected_clock_out: "2026-12-08T23:00:00.000Z",
    review_status: "approved",
    is_edited_by_admin: true,
  });
  assert.deepEqual(keys(x), ["approved", "manual"]);
});

test("late after the nudge window, with the reason saved", () => {
  const start = "2026-12-08T14:45:00.000Z"; // 15 min before the punch
  const pills = punchPills(p({ override_reason: "Bus late" }), start, NOW);
  assert.equal(pills.find((x) => x.key === "late")?.label, "Late · reason saved");
  assert.ok(!keys(base, "2026-12-08T14:55:00.000Z").includes("late")); // 5 min: not late
});

test("unscheduled and manual pills", () => {
  assert.deepEqual(keys(p({ scheduled_shift_id: null })), ["approved", "unscheduled"]);
  assert.deepEqual(keys(p({ shift_entry_type: "Manual_Entry" })), ["approved", "manual"]);
});

test("hours: quarter-hour codes round each punch; totals add rows without re-rounding", () => {
  // 8:00a–8:07a = 7 min → 0 units; 8:00a–8:08a = 8 min → 1 unit (0.25 h)
  const a = p({ clock_out_timestamp: "2026-12-08T15:07:00.000Z" });
  const b = p({ id: "t2", clock_out_timestamp: "2026-12-08T15:08:00.000Z" });
  assert.equal(punchHours(a), 0);
  assert.equal(punchHours(b), 0.25);
  assert.equal(totalHours([a, b, b]), 0.5); // 0 + 0.25 + 0.25, not round(23 min)
  assert.equal(punchHours(p({ clock_out_timestamp: null })), null);
});

test("hours: daily-rate codes show plain hours", () => {
  const x = p({ service_type_code: "HHS", clock_out_timestamp: "2026-12-08T15:10:00.000Z" });
  assert.equal(punchHours(x), 10 / 60);
});

test("hours use an approved fix, not a waiting one", () => {
  const fix = {
    corrected_clock_in: base.clock_in_timestamp,
    corrected_clock_out: "2026-12-08T17:00:00.000Z",
  };
  assert.equal(punchHours(p({ ...fix, review_status: "approved" })), 2);
  assert.equal(punchHours(p({ ...fix, review_status: "needs_review" })), 8);
});

test("filters", () => {
  const pills = punchPills(
    p({ scheduled_shift_id: null, shift_entry_type: "Manual_Entry" }),
    null,
    NOW,
  );
  assert.ok(matchesFilter(pills, undefined));
  assert.ok(matchesFilter(pills, "unscheduled"));
  assert.ok(matchesFilter(pills, "manual"));
  assert.ok(!matchesFilter(pills, "fix"));
  assert.ok(!matchesFilter(pills, "missing"));
});

test("datetime-local values are Denver wall clock both ways", () => {
  assert.equal(toDenverInput("2026-12-08T15:05:00.000Z"), "2026-12-08T08:05");
  assert.equal(fromDenverInput("2026-12-08T08:05"), "2026-12-08T15:05:00.000Z");
  assert.equal(fromDenverInput(""), null);
  assert.equal(toDenverInput(null), "");
});

test("punchProblem", () => {
  const a = "2026-12-08T15:00:00.000Z";
  assert.match(punchProblem(a, null, "why") ?? "", /both/);
  assert.match(punchProblem(a, a, "why") ?? "", /after/);
  assert.match(punchProblem(a, "2026-12-10T15:00:00.000Z", "why") ?? "", /24 hours/);
  assert.match(punchProblem(a, "2026-12-08T16:00:00.000Z", " ") ?? "", /why/i);
  assert.equal(punchProblem(a, "2026-12-08T16:00:00.000Z", "Forgot"), null);
});

test("history in plain words, for every entry shape", () => {
  const log = [
    {
      kind: "staff_correction_request",
      requested_by: "s1",
      requested_at: "2026-12-08T23:00:00.000Z",
      from: { clock_in: base.clock_in_timestamp, clock_out: "2026-12-09T01:00:00.000Z" },
      to: { clock_in: base.clock_in_timestamp, clock_out: "2026-12-08T23:00:00.000Z" },
      reason: "Forgot to clock out",
    },
    correctionEntry({
      by: "a1",
      byName: "Dana Admin",
      at: "2026-12-09T16:00:00.000Z",
      from: { in: base.clock_in_timestamp, out: null },
      to: { in: base.clock_in_timestamp, out: "2026-12-08T23:00:00.000Z" },
      reason: "Per house log",
    }),
    {
      timestamp: "2026-11-01T00:00:00.000Z",
      admin: "Old Admin",
      field_changed: "status",
      old_value: "Active",
      new_value: "Approved",
    },
    { something: "else" },
  ];
  const lines = historyLines(log, (id) => (id === "s1" ? "Dev Lee" : "Someone"));
  assert.equal(lines.length, 4);
  assert.match(
    lines[0]!.text,
    /^Dev Lee asked to change Dec 8, 2026 8a – 6p to Dec 8, 2026 8a – 4p\. Reason: “Forgot to clock out”/,
  );
  assert.match(
    lines[1]!.text,
    /^Dana Admin fixed the punch: Dec 8, 2026 8a – no clock-out → Dec 8, 2026 8a – 4p\. The original stays on record/,
  );
  assert.equal(lines[2]!.text, "Old Admin changed the status from Active to Approved.");
  assert.equal(lines[3]!.text, "A change was recorded.");
  assert.deepEqual(
    historyLines(null, () => ""),
    [],
  );
});

test("an added punch never blocks: rule findings become notes, blocks first", () => {
  const notes = ruleNotes([
    { level: "warn", message: "Over 40 hours this week." },
    { level: "block", message: "Ava's CPR card expired." },
    { level: "warn", message: "Over 40 hours this week." },
  ]);
  assert.deepEqual(notes, ["Ava's CPR card expired.", "Over 40 hours this week."]);
  const e = addedEntry({
    by: "u",
    byName: "Dane",
    at: "2026-12-10T10:00:00Z",
    to: { in: "2026-12-10T08:00:00Z", out: "2026-12-10T09:00:00Z" },
    reason: "Worked it",
    ruleNotes: notes,
  });
  assert.deepEqual(e.rule_notes, notes);
  assert.equal(ruleNotes([]).length, 0);
});
