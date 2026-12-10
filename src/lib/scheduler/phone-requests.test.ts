// B13: the words on My Schedule › Requests and the team member's own punches.
import test from "node:test";
import assert from "node:assert/strict";
import {
  affectedSummary,
  requestsSub,
  swapAskLine,
  swapPill,
  timeOffPill,
  timeOffProblem,
  timeOffSentText,
} from "./phone-requests.ts";
import { myCards } from "./my-cards.ts";
import { historyLines, staffAddedEntry, staffFixEntry } from "./punch-history.ts";
import {
  fixBlocked,
  myPunchPill,
  myPunchProblem,
  myPunchTimes,
  type MyPunch,
} from "./my-punches.ts";

// Tue Dec 15, 2026 3p–11p Denver; Wed Dec 16 7a–3p.
const TUE = {
  starts_at: "2026-12-15T22:00:00.000Z",
  ends_at: "2026-12-16T06:00:00.000Z",
  place: "Maple House",
};
const WED = {
  starts_at: "2026-12-16T14:00:00.000Z",
  ends_at: "2026-12-16T22:00:00.000Z",
  place: "Sam",
};

test("the time-off summary lists the shifts they'd miss before sending", () => {
  assert.equal(affectedSummary([]), "Nothing scheduled those days.");
  assert.equal(affectedSummary([TUE]), "1 shift needs someone else: Tue 3p–11p Maple House.");
  assert.equal(
    affectedSummary([TUE, WED, WED, WED]),
    "4 shifts need someone else: Tue 3p–11p Maple House, Wed 7a–3p Sam, Wed 7a–3p Sam, and 1 more.",
  );
  assert.equal(timeOffSentText(2), "Sent · 2 shifts need someone else");
  assert.equal(timeOffSentText(1), "Sent · 1 shift needs someone else");
  assert.equal(timeOffSentText(0), "Sent to your lead");
});

test("time-off form checks and pills", () => {
  assert.equal(timeOffProblem("", "", "2026-12-10"), "Pick the first and last day.");
  assert.equal(
    timeOffProblem("2026-12-15", "2026-12-14", "2026-12-10"),
    "The last day is before the first.",
  );
  assert.equal(
    timeOffProblem("2026-12-01", "2026-12-02", "2026-12-10"),
    "Those days are already past.",
  );
  assert.equal(timeOffProblem("2026-12-15", "2026-12-15", "2026-12-10"), null);
  assert.deepEqual(timeOffPill("pending"), { label: "Waiting", tone: "warn" });
  assert.equal(timeOffPill("denied").label, "Not approved");
  assert.equal(requestsSub("give"), "give");
  assert.equal(requestsSub("x"), "off");
});

test("give-away and swap pills say who it's waiting on", () => {
  const base = { kind: "swap", status: "pending", partner_status: "pending", partner: "Leo" };
  assert.equal(swapPill(base).label, "Waiting for Leo");
  assert.equal(swapPill({ ...base, partner_status: "accepted" }).label, "Waiting for your lead");
  assert.equal(
    swapPill({ ...base, status: "denied", partner_status: "declined" }).label,
    "Declined",
  );
  assert.equal(swapPill({ ...base, kind: "give_away", partner: null }).label, "With your lead");
  assert.equal(swapPill({ ...base, status: "approved" }).label, "Done");
  assert.equal(swapAskLine("Ben", TUE), "Ben asked you to take Tue 3p–11p");
});

const punch: MyPunch = {
  id: "p1",
  client_id: "c1",
  service_type_code: "SLH",
  scheduled_shift_id: "s1",
  clock_in_timestamp: "2026-12-08T15:00:00.000Z",
  clock_out_timestamp: "2026-12-08T23:00:00.000Z",
  corrected_clock_in: null,
  corrected_clock_out: null,
  review_status: "clean",
  review_note: null,
  is_edited_by_admin: false,
  shift_entry_type: "Client_Profile_Pass",
  override_reason: null,
  edit_reason: null,
};
const NOW = new Date("2026-12-10T18:00:00.000Z");

test("Fix it is off while a fix waits, after an admin fix, and while still clocked in", () => {
  assert.equal(fixBlocked(punch, NOW), null);
  assert.match(
    fixBlocked({ ...punch, review_status: "needs_review" }, NOW) ?? "",
    /already waiting/,
  );
  assert.match(
    fixBlocked({ ...punch, review_status: "approved", is_edited_by_admin: true }, NOW) ?? "",
    /already fixed/,
  );
  assert.equal(
    fixBlocked({ ...punch, review_status: "rejected" }, NOW),
    null,
    "sent back: fix again",
  );
  const open = {
    ...punch,
    clock_in_timestamp: "2026-12-10T15:00:00.000Z",
    clock_out_timestamp: null,
  };
  assert.match(fixBlocked(open, NOW) ?? "", /still clocked in/);
  assert.equal(
    fixBlocked({ ...open, clock_in_timestamp: punch.clock_in_timestamp }, NOW),
    null,
    "forgot to clock out",
  );
});

test("a fix or missed punch needs both times, a reason, and nothing in the future", () => {
  assert.equal(
    myPunchProblem(punch.clock_in_timestamp, punch.clock_out_timestamp, "Forgot", NOW),
    null,
  );
  assert.match(
    myPunchProblem(punch.clock_in_timestamp, punch.clock_out_timestamp, "", NOW) ?? "",
    /why/,
  );
  assert.match(
    myPunchProblem("2026-12-10T19:00:00.000Z", "2026-12-10T20:00:00.000Z", "Forgot", NOW) ?? "",
    /future/,
  );
});

test("the row shows Time's status and a waiting fix next to the original", () => {
  assert.equal(myPunchPill(punch, NOW).label, "Approved");
  const waiting = {
    ...punch,
    review_status: "needs_review",
    corrected_clock_in: punch.clock_in_timestamp,
    corrected_clock_out: "2026-12-09T00:00:00.000Z",
  };
  assert.equal(myPunchPill(waiting, NOW).label, "Fix waiting");
  assert.equal(myPunchTimes(waiting), "8a – 4p · fix sent: 8a – 5p");
  assert.equal(
    myPunchPill({ ...punch, review_status: "rejected" }, NOW).label,
    "Asked for more detail",
  );
});

test("a team member's own fix and missed punch read plainly in the punch's history", () => {
  const log = [
    staffAddedEntry({
      by: "s1",
      at: NOW.toISOString(),
      to: { in: punch.clock_in_timestamp, out: punch.clock_out_timestamp! },
      reason: "Forgot to clock in",
    }),
    staffFixEntry({
      by: "s1",
      at: NOW.toISOString(),
      from: { in: punch.clock_in_timestamp, out: null },
      to: { in: punch.clock_in_timestamp, out: punch.clock_out_timestamp! },
      reason: "Forgot out",
    }),
  ];
  const lines = historyLines(log, () => "Dev Lee").map((l) => l.text);
  assert.match(
    lines[0]!,
    /^Dev Lee added a missed punch \(Dec 8, 2026 8a – 4p\) for review\. Reason: “Forgot to clock in”\.$/,
  );
  assert.match(
    lines[1]!,
    /^Dev Lee asked to change Dec 8, 2026 8a – no clock-out to Dec 8, 2026 8a – 4p\./,
  );
});

test("My cards: worst first, with expiry, and Upload where it's needed", () => {
  const item = (id: string, over: Record<string, unknown> = {}) => ({
    id,
    title: id,
    evidence_type: "upload",
    expires_on: null,
    next_due_on: null,
    opted_out_at: null,
    ...over,
  });
  const file = (item_id: string, review_status: string | null = "accepted") => ({
    item_id,
    review_status,
    uploaded_at: "2026-01-01T00:00:00Z",
    attested_at: null,
  });
  const cards = myCards(
    [
      item("CPR", { expires_on: "2026-12-20" }),
      item("Orientation"),
      item("Driver", { expires_on: "2027-06-01" }),
      item("ABI", { expires_on: "2026-12-01" }),
      item("Skipped", { opted_out_at: "2026-01-01" }),
      item("TB"),
    ],
    [file("CPR"), file("Driver"), file("ABI"), file("Orientation"), file("TB", "pending")],
    "2026-12-10",
  );
  assert.deepEqual(
    cards.map((c) => [c.title, c.line, c.upload]),
    [
      ["ABI", "Expired Dec 1, 2026", true],
      ["CPR", "Expires Dec 20, 2026 · 10 days", true],
      ["TB", "Sent · waiting for review", false],
      ["Driver", "Expires Jun 1, 2027", false],
      ["Orientation", "No expiry", false],
    ],
  );
});
