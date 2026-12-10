// The flat field keys the document extractor emits for contacts, the staff
// must-knows alert, insurance and "about me" (document-extraction.ts), and
// where each one lands: client_contacts, clients.special_directions,
// clients.insurance, clients.about_me. Stored import jobs hold these keys, so
// they never change. Read by Smart Import (import-schema.ts, document-review.ts,
// import-custom-fields.ts), the profile field registry and the forms prefill.
import { CONTACT_ROLE_LABELS, type ContactFields, type ContactRole } from "./contacts/contacts.ts";

/** Extractor key for a staff must-know / safety notice (→ clients.special_directions). */
export const IMPORT_ALERT_KEY = "clinical_alert";

/** Extractor keys that land in the single-source columns. */
export const IMPORT_SINGLE_SOURCE_KEYS = {
  /** → clients.insurance */
  insurance: "medical_insurance",
  /** → clients.about_me (with living) */
  activities: "preferred_activities",
  /** → clients.about_me (with activities) */
  living: "preferred_living",
} as const;

/** Flat contact fields from one import, by extractor key. */
export type ImportedContactFields = Partial<Record<string, string | null | undefined>>;

/** Another provider named on an imported authorization (1056). */
export interface ImportedExternalService {
  provider_name: string | null;
  service_code: string | null;
  note: string | null;
}

export type ImportedContact = ContactFields & { sort: number; ended_on: string | null };

type Slot = {
  role: ContactRole;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  relationship?: string;
  fixedRelationship?: string;
  company?: string;
  notes?: string;
  primary: boolean;
  sort: number;
};

// In priority order: when two slots give the same person, the first one wins.
const SLOTS: Slot[] = [
  { role: "guardian", name: "guardian_name", relationship: "guardian_relationship", phone: "guardian_phone", email: "guardian_email", address: "guardian_address", primary: true, sort: 0 },
  { role: "emergency", name: "emergency_contact_name", relationship: "emergency_contact_relationship", phone: "emergency_contact_phone", address: "emergency_contact_address", notes: "emergency_contact_instructions", primary: true, sort: 0 },
  { role: "emergency", name: "emergency_contact_2_name", relationship: "emergency_contact_2_relationship", phone: "emergency_contact_2_phone", address: "emergency_contact_2_address", notes: "emergency_contact_2_instructions", primary: false, sort: 1 },
  { role: "support_coordinator", name: "support_coordinator_name", phone: "support_coordinator_phone", email: "support_coordinator_email", company: "support_coordinator_company", primary: true, sort: 0 },
  { role: "primary_doctor", name: "primary_care_name", phone: "primary_care_phone", address: "physician_address", primary: true, sort: 0 },
  { role: "primary_doctor", name: "pcp_name", phone: "pcp_phone", address: "physician_address", primary: false, sort: 1 },
  { role: "prescriber", name: "prescriber_name", phone: "prescriber_phone", primary: true, sort: 0 },
  { role: "prescriber", name: "med_prescriber_name", phone: "med_prescriber_phone", primary: false, sort: 1 },
  { role: "psychiatrist", name: "psychiatrist_name", phone: "psychiatrist_phone", address: "psychiatrist_address", primary: true, sort: 0 },
  { role: "neurologist", name: "neurologist_name", phone: "neurologist_phone", primary: true, sort: 0 },
  { role: "dentist", name: "dentist_name", phone: "dentist_phone", address: "dentist_address", primary: true, sort: 0 },
  { role: "specialist", name: "specialist_name", phone: "specialist_phone", primary: true, sort: 0 },
  { role: "other_provider", name: "residential_provider", fixedRelationship: "Residential provider", primary: false, sort: 0 },
  { role: "other_provider", name: "day_program_provider", fixedRelationship: "Day program provider", primary: false, sort: 1 },
];

export type ContactPart = "name" | "phone" | "email" | "address" | "relationship" | "company" | "notes";

const PARTS: readonly ContactPart[] = ["name", "phone", "email", "address", "relationship", "company", "notes"];

/**
 * Extractor key → the contact it fills:
 * role, part, and slot (0 = the main contact for the role, 1 = the second).
 */
export const IMPORT_CONTACT_KEYS: Readonly<Record<string, { role: ContactRole; part: ContactPart; slot: number }>> =
  (() => {
    const out: Record<string, { role: ContactRole; part: ContactPart; slot: number }> = {};
    const slotOf = new Map<ContactRole, number>();
    for (const s of SLOTS) {
      if (s.fixedRelationship) continue;
      const slot = slotOf.get(s.role) ?? 0;
      slotOf.set(s.role, slot + 1);
      for (const part of PARTS) {
        const key = s[part];
        if (key && !(key in out)) out[key] = { role: s.role, part, slot };
      }
    }
    return out;
  })();

/** The extractor key for a contact role + part + slot (throws when there is none). */
export function importContactKey(role: ContactRole, part: ContactPart, slot = 0): string {
  const hit = Object.entries(IMPORT_CONTACT_KEYS).find(
    ([, v]) => v.role === role && v.part === part && v.slot === slot,
  );
  if (!hit) throw new Error(`No import key for ${role}.${part}[${slot}]`);
  return hit[0];
}

function clean(v: unknown): string | null {
  if (v == null) return null;
  const s = String(v).trim();
  return s ? s : null;
}

const NAMELESS_LABEL: Record<ContactRole, string> = {
  ...CONTACT_ROLE_LABELS,
  other_provider: "Provider",
};

function dedupeKey(c: ImportedContact): string {
  return `${c.role}|${c.name.toLowerCase()}|${(c.phone ?? "").replace(/\D/g, "")}`;
}

function build(
  role: ContactRole,
  raw: { name: unknown; phone?: unknown; email?: unknown; address?: unknown; relationship?: unknown; company?: unknown; notes?: unknown },
  primary: boolean,
  sort: number,
): ImportedContact | null {
  const phone = clean(raw.phone);
  const email = clean(raw.email);
  const name = clean(raw.name) ?? (phone || email ? NAMELESS_LABEL[role] : null);
  if (!name) return null;
  return {
    role,
    name,
    relationship: clean(raw.relationship),
    phone,
    email,
    address: clean(raw.address),
    company: clean(raw.company),
    notes: clean(raw.notes),
    is_primary: primary,
    sort,
    ended_on: null,
  };
}

/**
 * Contacts from one import's flat fields plus the other providers on its
 * authorizations. Empty entries are skipped, a nameless entry with a phone or
 * email is named after its role, and the same role+name+phone appears once.
 */
export function contactsFromImport(
  fields: ImportedContactFields,
  externalServices: readonly ImportedExternalService[] = [],
): ImportedContact[] {
  const out: ImportedContact[] = [];
  const seen = new Set<string>();
  const push = (c: ImportedContact | null) => {
    if (!c) return;
    const key = dedupeKey(c);
    if (seen.has(key)) return;
    seen.add(key);
    out.push(c);
  };
  const g = (k: string | undefined) => (k ? fields[k] : null);
  for (const s of SLOTS) {
    push(
      build(
        s.role,
        {
          name: g(s.name),
          phone: g(s.phone),
          email: g(s.email),
          address: g(s.address),
          relationship: s.fixedRelationship ?? g(s.relationship),
          company: g(s.company),
          notes: g(s.notes),
        },
        s.primary,
        s.sort,
      ),
    );
  }
  externalServices.forEach((x, i) => {
    const code = clean(x.service_code);
    push(
      build(
        "other_provider",
        { name: x.provider_name, relationship: code ? `Provides ${code.toUpperCase()}` : null, notes: x.note },
        false,
        2 + i,
      ),
    );
  });
  return out;
}

function joinLines(parts: (string | null)[]): string | null {
  const kept = parts.filter((p): p is string => !!p);
  return kept.length ? kept.join("\n") : null;
}

const labelled = (label: string, v: string | null) => (v ? `${label}${v}` : null);

/** About me from imported activities and preferred living; null when both are empty. */
export function aboutMeFromImport(a: { activities?: string[] | null; living?: string | null }): string | null {
  return joinLines([
    labelled("Enjoys: ", clean((a.activities ?? []).join(", "))),
    labelled("Preferred living: ", clean(a.living)),
  ]);
}
