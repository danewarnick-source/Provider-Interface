import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  IMPORT_CONTACT_KEYS,
  aboutMeFromImport,
  contactsFromImport,
  importContactKey,
} from "./import-contact-keys.ts";

describe("contactsFromImport", () => {
  it("maps each key group to a role", () => {
    const out = contactsFromImport({
      guardian_name: "Gwen Sample",
      guardian_phone: "555-0101",
      guardian_relationship: "Mother",
      guardian_email: "g@example.test",
      emergency_contact_name: "Eli Sample",
      emergency_contact_phone: "555-0102",
      emergency_contact_instructions: "Call after 5",
      support_coordinator_name: "Sam Coord",
      support_coordinator_email: "sc@example.test",
      support_coordinator_company: "Coord Co",
      primary_care_name: "Dr Primary",
      physician_address: "1 Clinic Way",
      dentist_name: "Dr Tooth",
      dentist_address: "2 Smile St",
      med_prescriber_name: "Dr Rx",
      residential_provider: "Home Provider",
    });
    const byRole = Object.fromEntries(out.map((c) => [`${c.role}:${c.name}`, c]));
    assert.equal(byRole["guardian:Gwen Sample"].relationship, "Mother");
    assert.equal(byRole["guardian:Gwen Sample"].email, "g@example.test");
    assert.equal(byRole["guardian:Gwen Sample"].is_primary, true);
    assert.equal(byRole["emergency:Eli Sample"].notes, "Call after 5");
    assert.equal(byRole["support_coordinator:Sam Coord"].company, "Coord Co");
    assert.equal(byRole["primary_doctor:Dr Primary"].address, "1 Clinic Way");
    assert.equal(byRole["dentist:Dr Tooth"].address, "2 Smile St");
    assert.equal(byRole["prescriber:Dr Rx"].is_primary, false);
    assert.equal(byRole["other_provider:Home Provider"].relationship, "Residential provider");
    assert.equal(out.length, 7);
  });

  it("skips empty values and names a nameless contact after its role", () => {
    const out = contactsFromImport({
      guardian_name: "  ",
      emergency_contact_name: "",
      emergency_contact_phone: "555-0199",
      neurologist_name: null,
    });
    assert.deepEqual(
      out.map((c) => [c.role, c.name, c.phone]),
      [["emergency", "Emergency contact", "555-0199"]],
    );
  });

  it("de-duplicates the same role + name + phone (phone digits only)", () => {
    const out = contactsFromImport({
      emergency_contact_name: "Eli Sample",
      emergency_contact_phone: "(555) 010-2000",
      emergency_contact_2_name: "Eli Sample",
      emergency_contact_2_phone: "555-010-2000",
      primary_care_name: "Dr Same",
      primary_care_phone: "555-0300",
      pcp_name: "dr same",
      pcp_phone: "5550300",
    });
    assert.equal(out.filter((c) => c.role === "emergency").length, 1);
    assert.equal(out.filter((c) => c.role === "primary_doctor").length, 1);
  });

  it("adds the other providers from the authorization", () => {
    const out = contactsFromImport({}, [{ provider_name: "Day Place", service_code: "dsg", note: "Weekdays" }]);
    const svc = out.find((c) => c.role === "other_provider")!;
    assert.equal(svc.relationship, "Provides DSG");
    assert.equal(svc.notes, "Weekdays");
    assert.equal(svc.sort, 2);
  });
});

describe("aboutMeFromImport", () => {
  it("joins activities and preferred living", () => {
    assert.equal(
      aboutMeFromImport({ activities: ["Hiking", "Music"], living: "Own apartment" }),
      "Enjoys: Hiking, Music\nPreferred living: Own apartment",
    );
    assert.equal(aboutMeFromImport({ living: " " }), null);
  });
});

describe("IMPORT_CONTACT_KEYS / importContactKey", () => {
  it("maps keys to role, part and slot both ways", () => {
    assert.deepEqual(IMPORT_CONTACT_KEYS.guardian_phone, { role: "guardian", part: "phone", slot: 0 });
    assert.deepEqual(IMPORT_CONTACT_KEYS.emergency_contact_2_name, { role: "emergency", part: "name", slot: 1 });
    assert.deepEqual(IMPORT_CONTACT_KEYS.pcp_phone, { role: "primary_doctor", part: "phone", slot: 1 });
    assert.equal(IMPORT_CONTACT_KEYS.physician_address.slot, 0);
    assert.equal(importContactKey("support_coordinator", "email"), "support_coordinator_email");
    assert.equal(importContactKey("emergency", "phone", 1), "emergency_contact_2_phone");
    assert.throws(() => importContactKey("representative", "name"), /No import key/);
  });
});
