import assert from "node:assert/strict";
import { test } from "node:test";
import {
  checkDraft,
  draftPrompt,
  draftSources,
  parseDraft,
  unsupportedNames,
} from "./note-draft.ts";

const entries = [
  { staff: "Sara Lee", kind: "goal", goal: "Cooking", text: "Riley browned the meat for 3 tacos." },
  { staff: "Johnny Ray", kind: "group", goal: null, text: "Played cards with Sam after dinner." },
];
const sources = draftSources(entries);

test("sources label each entry with who wrote it and its kind", () => {
  assert.equal(sources[0], "Sara Lee · Goal (goal: Cooking): Riley browned the meat for 3 tacos.");
  assert.equal(sources[1], "Johnny Ray · Group activity: Played cards with Sam after dinner.");
  const p = draftPrompt("Riley", entries);
  assert.match(p.system, /NEVER invent/);
  assert.match(p.user, /Johnny Ray/);
});

test("a draft drawn only from the entries passes", () => {
  const r = checkDraft(
    "Riley browned the meat for 3 tacos with Sara Lee. After dinner he played cards with Sam and Johnny Ray.",
    sources,
  );
  assert.deepEqual(r, {
    ok: true,
    text: "Riley browned the meat for 3 tacos with Sara Lee. After dinner he played cards with Sam and Johnny Ray.",
  });
});

test("an invented name, number or date throws the draft away", () => {
  const name = checkDraft("Riley went bowling with Maria.", sources);
  assert.equal(name.ok, false);
  assert.ok(!name.ok && name.facts.includes("Maria"));
  const num = checkDraft("Riley made 5 tacos.", sources);
  assert.ok(!num.ok && num.facts.includes("5"));
  const date = checkDraft("On December 4 Riley cooked.", sources);
  assert.equal(date.ok, false);
  assert.equal(checkDraft("  ", sources).ok, false);
});

test("names allow sentence starters and possessives of known names", () => {
  assert.deepEqual(unsupportedNames("The staff said Riley's dinner was good.", sources), []);
});

test("parse the JSON answer", () => {
  assert.equal(parseDraft('{"summary":" Riley cooked. "}'), "Riley cooked.");
  assert.equal(parseDraft('```json\n{"summary":"x"}\n```'), "x");
  assert.equal(parseDraft("not json"), "");
});
