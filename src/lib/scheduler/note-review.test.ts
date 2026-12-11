import assert from "node:assert/strict";
import { test } from "node:test";
import {
  approveProblem,
  contractChecks,
  entryKindLabel,
  hhsDayKind,
  hhsSummary,
  isDayOpen,
  noteAuthors,
  noteEntries,
  noteStatus,
  type NoteFacts,
} from "./note-review.ts";
import { addAmendment, currentText, readAmendments } from "./note-amendments.ts";
import { OVERNIGHT_AWAY_REFUSAL, overnightAction } from "./overnight.ts";

const SARA = "s1";
const JOHNNY = "j1";
const names = new Map([
  [SARA, "Sara Lee"],
  [JOHNNY, "Johnny Ray"],
]);
const entry = (
  user_id: string,
  at: string,
  over: Partial<{ status: string; narrative: string }> = {},
) => ({
  user_id,
  status: over.status ?? "pending_approval",
  narrative: over.narrative ?? "Riley cooked dinner with prompts.",
  created_at: at,
});

const rhs = (over: Partial<NoteFacts> = {}): NoteFacts => ({
  code: "RHS",
  date: "2026-12-10",
  clientName: "Riley H.",
  entries: [entry(JOHNNY, "2026-12-10T20:00:00Z"), entry(SARA, "2026-12-10T15:00:00Z")],
  staffNames: names,
  summary: "Riley cooked dinner.",
  overnight: false,
  absence: null,
  ...over,
});

test("RHS note with entries from two staff and a saved summary passes every check", () => {
  const checks = contractChecks(rhs());
  assert.ok(checks.every((c) => c.ok));
  assert.deepEqual(noteAuthors(rhs()), ["Sara Lee", "Johnny Ray"]);
  assert.equal(checks.find((c) => c.key === "staff")!.value, "Sara Lee, Johnny Ray");
});

test("RHS without a saved summary is missing the written summary", () => {
  const c = contractChecks(rhs({ summary: "  " })).find((x) => x.key === "summary")!;
  assert.equal(c.ok, false);
  assert.equal(c.value, "Not written yet");
});

test("no entries fails staff and summary", () => {
  const checks = contractChecks(rhs({ entries: [] }));
  assert.equal(checks.find((c) => c.key === "staff")!.ok, false);
  assert.equal(checks.find((c) => c.key === "summary")!.ok, false);
});

test("sent-back entries don't count toward the note", () => {
  const f = rhs({ entries: [entry(SARA, "2026-12-10T15:00:00Z", { status: "rejected" })] });
  assert.deepEqual(noteAuthors(f), []);
  assert.equal(contractChecks(f).find((c) => c.key === "staff")!.ok, false);
});

test("an unsigned imported entry fails the staff check", () => {
  const f = rhs({
    entries: [entry(SARA, "2026-12-10T15:00:00Z", { status: "pending_staff_attestation" })],
  });
  const c = contractChecks(f).find((x) => x.key === "staff")!;
  assert.equal(c.ok, false);
  assert.match(c.value, /not signed/);
});

test("HHS: the host's note is the summary; the overnight must be confirmed", () => {
  const f = rhs({ code: "HHS", summary: null, entries: [entry(SARA, "2026-12-10T22:00:00Z")] });
  const checks = contractChecks(f);
  assert.equal(checks.find((c) => c.key === "summary")!.ok, true);
  const o = checks.find((c) => c.key === "overnight")!;
  assert.equal(o.ok, false);
  assert.equal(o.value, "Overnight not confirmed");
  assert.ok(contractChecks({ ...f, overnight: true }).every((c) => c.ok));
});

test("an absence day checks the reason, not entries", () => {
  const checks = contractChecks(rhs({ entries: [], absence: { reason: "Hospital" } }));
  assert.deepEqual(
    checks.map((c) => c.key),
    ["person", "date", "code", "absence"],
  );
  assert.ok(checks.every((c) => c.ok));
  assert.equal(
    contractChecks(rhs({ absence: { reason: "" } })).find((c) => c.key === "absence")!.ok,
    false,
  );
});

test("status order: approved, away elsewhere, absent, open, sent back, ready / missing", () => {
  const base = {
    approved: false,
    dayKind: "home" as const,
    absent: false,
    dayOpen: false,
    entries: [{ status: "pending_approval" }],
    checks: [{ ok: true }],
  };
  assert.equal(noteStatus(base), "ready");
  assert.equal(noteStatus({ ...base, checks: [{ ok: false }] }), "missing");
  assert.equal(noteStatus({ ...base, entries: [{ status: "rejected" }] }), "sent_back");
  assert.equal(noteStatus({ ...base, dayOpen: true }), "open");
  assert.equal(noteStatus({ ...base, absent: true, dayOpen: true }), "absent");
  assert.equal(noteStatus({ ...base, dayKind: "elsewhere", absent: true }), "away_not_hhs");
  assert.equal(noteStatus({ ...base, approved: true, dayKind: "elsewhere" }), "approved");
});

test("RHS day closes when every home shift clocked out, or the day is over", () => {
  assert.equal(isDayOpen("RHS", "2026-12-09", "2026-12-10"), false);
  assert.equal(isDayOpen("RHS", "2026-12-10", "2026-12-10"), true);
  assert.equal(isDayOpen("RHS", "2026-12-10", "2026-12-10", [{ clockedOut: true }]), false);
  assert.equal(
    isDayOpen("RHS", "2026-12-10", "2026-12-10", [{ clockedOut: true }, { clockedOut: false }]),
    true,
  );
  assert.equal(isDayOpen("HHS", "2026-12-10", "2026-12-10", [{ clockedOut: true }]), true);
  assert.equal(isDayOpen("HHS", "2026-12-11", "2026-12-10"), true);
});

test("host away: elsewhere is not HHS; covered in the home still is", () => {
  const off = (coverage: string | null, status = "approved") => ({
    staff_id: "host",
    start_date: "2026-12-09",
    end_date: "2026-12-11",
    status,
    coverage,
  });
  assert.equal(hhsDayKind("host", [], "2026-12-10"), "home");
  assert.equal(hhsDayKind("host", [off("shifts")], "2026-12-10"), "covered");
  assert.equal(hhsDayKind("host", [off(null)], "2026-12-10"), "covered");
  assert.equal(hhsDayKind("host", [off("elsewhere")], "2026-12-10"), "elsewhere");
  assert.equal(hhsDayKind("host", [off("elsewhere", "pending")], "2026-12-10"), "home");
  assert.equal(hhsDayKind("host", [off("elsewhere")], "2026-12-12"), "home");
  assert.equal(hhsDayKind(null, [off("elsewhere")], "2026-12-10"), "home");
  assert.equal(hhsDayKind("other", [off("elsewhere")], "2026-12-10"), "home");
});

test("which entries make the note", () => {
  const rows = [{ entry_kind: null }, { entry_kind: "goal" }, { entry_kind: "group" }];
  assert.equal(noteEntries("RHS", "home", rows).length, 2);
  assert.equal(noteEntries("HHS", "home", rows).length, 1);
  assert.equal(noteEntries("HHS", "covered", rows).length, 3);
});

test("HHS summary joins the notes in time order", () => {
  assert.equal(
    hhsSummary([
      { narrative: " second ", created_at: "2026-12-10T20:00:00Z" },
      { narrative: "first", created_at: "2026-12-10T10:00:00Z" },
    ]),
    "first\n\nsecond",
  );
});

test("approve needs an entry and every check", () => {
  const ok = contractChecks(rhs());
  assert.equal(approveProblem("ready", ok, 2), null);
  assert.match(approveProblem("ready", ok, 0)!, /no entries/);
  assert.match(approveProblem("approved", ok, 2)!, /already/);
  const bad = contractChecks(rhs({ summary: null }));
  assert.match(approveProblem("missing", bad, 2)!, /Written summary/);
});

test("amendments keep before and after, need a reason and a change", () => {
  const at = "2026-12-11T17:00:00Z";
  const first = addAmendment([], "Original.", {
    reason: "Wrong meal",
    text: "Fixed.",
    by: "lead",
    byName: "Rosa",
    at,
  });
  assert.ok(first.ok);
  if (!first.ok) return;
  assert.deepEqual(first.list[0], {
    at,
    by: "lead",
    by_name: "Rosa",
    reason: "Wrong meal",
    before: "Original.",
    after: "Fixed.",
  });
  assert.equal(currentText("Original.", first.list), "Fixed.");
  const second = addAmendment(first.list, "Original.", {
    reason: "More",
    text: "Fixed again.",
    by: "lead",
    byName: "Rosa",
    at,
  });
  assert.ok(second.ok && second.list[1]!.before === "Fixed.");
  assert.equal(
    addAmendment([], "A", { reason: " ", text: "B", by: "x", byName: "x", at }).ok,
    false,
  );
  assert.equal(
    addAmendment([], "A", { reason: "r", text: " A ", by: "x", byName: "x", at }).ok,
    false,
  );
  assert.deepEqual(readAmendments([{ after: "x" }, null, 3]), [{ after: "x" }]);
  assert.deepEqual(readAmendments("nope"), []);
});

test("entry kind labels", () => {
  assert.equal(entryKindLabel("group"), "Group activity");
  assert.equal(entryKindLabel(null), "Daily note");
});

test("overnight marks Present only on an empty day, never over Away", () => {
  assert.equal(overnightAction(null), "insert");
  assert.equal(overnightAction({ presence_status: "Present" }), "keep");
  assert.deepEqual(overnightAction({ presence_status: "Away" }), { error: OVERNIGHT_AWAY_REFUSAL });
});
