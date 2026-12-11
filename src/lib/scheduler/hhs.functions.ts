import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireOrgMembership } from "@/integrations/supabase/require-org";
import { z } from "zod";
import { denverYmd } from "@/lib/denver-date";
import {
  markOvernight,
  overnightPlan,
  requireOvernightConfirmer,
} from "@/lib/scheduler/overnight.server";

// ---------- Schemas ----------
const OrgInput = z.object({ organizationId: z.string().uuid() });

// ---------- Daily Records ----------
// The host's daily note (HHS hub). It never marks attendance on its own
// (Dane, Dec 11, Q2): the host answers "[Name] stayed here overnight", and
// only yes marks that day Present, signed by the host (overnight.server.ts);
// an Away day is refused, never overwritten. An approved day's note is
// locked (Review notes, B17): a change there is the lead's amendment.
export const saveDailyRecord = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({
      organizationId:    z.string().uuid(),
      clientId:          z.string().uuid(),
      recordDate:        z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      narrative:         z.string().min(1).max(8000),
      pcspGoalsAddressed: z.array(z.string().max(500)).max(50).default([]),
      goalIds:           z.array(z.string().uuid()).max(50).default([]),
      supportIds:        z.array(z.string().uuid()).max(100).default([]),
      aiStatus:          z.string().nullable().optional(),
      aiFeedback:        z.string().nullable().optional(),
      signatureDataUrl:  z.string().nullable().optional(),
      backdated:         z.boolean().optional().default(false),
      originalDueDate:   z.string().nullable().optional(),
      submittedLate:     z.boolean().optional().default(false),
      incidentRequired:  z.boolean(),
      stayedOvernight:   z.boolean(),
    }).parse(i)
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!supabase || !userId) return null;
    await requireOrgMembership(supabase, userId, data.organizationId, "staff");
    if (data.recordDate > denverYmd()) throw new Error("You can't write a note for a day that hasn't started.");
    const admin = (await import("@/integrations/supabase/client.server")).supabaseAdmin;
    const { data: approved, error: rvErr } = await admin
      .from("daily_note_reviews")
      .select("id")
      .eq("organization_id", data.organizationId)
      .eq("client_id", data.clientId)
      .eq("note_date", data.recordDate)
      .eq("service_code", "HHS")
      .not("approved_at", "is", null)
      .limit(1);
    if (rvErr) throw new Error(rvErr.message);
    if (approved?.length)
      throw new Error("This day's note is already approved. Ask your lead to amend it.");
    const ask = { orgId: data.organizationId, clientId: data.clientId, date: data.recordDate, userId };
    if (data.stayedOvernight) {
      await requireOvernightConfirmer(admin, ask);
      await overnightPlan(admin, ask);
    }
    const followupTypes = data.incidentRequired ? ["incident_report"] : [];
    const { error, data: row } = await supabase
      .from("daily_logs")
      .insert({
        organization_id:       data.organizationId,
        user_id:               userId,
        client_id:             data.clientId,
        log_date:              data.recordDate,
        narrative:             data.narrative,
        pcsp_goals_addressed:  data.pcspGoalsAddressed,
        goal_ids:              data.goalIds,
        support_ids:           data.supportIds,
        signature_data_url:    data.signatureDataUrl ?? null,
        status:                "pending_approval",
        ai_compliance_status:  data.aiStatus ?? null,
        ai_compliance_feedback: data.aiFeedback ?? null,
        backdated:             data.backdated ?? false,
        original_due_date:     data.originalDueDate ?? null,
        submitted_late:        data.submittedLate ?? false,
        requires_followup_form: data.incidentRequired,
        followup_form_types:   followupTypes,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    if (data.stayedOvernight) await markOvernight(admin, ask);
    return row;
  });

export const listDailyRecords = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => OrgInput.parse(i))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    if (!supabase || !context.userId) return [];
    const { data: rows, error } = await supabase
      .from("daily_logs")
      .select("*")
      .eq("organization_id", data.organizationId)
      .order("log_date", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

// ---------- Attendance ----------
export const setAttendance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({
      organizationId:      z.string().uuid(),
      clientId:            z.string().uuid(),
      recordDate:          z.string(),
      presenceStatus:      z.enum(["Present", "Away"]),
      awayReason:          z.string().nullable().optional(),
      awayCategory:        z.enum(["Hospitalization", "Family Leave", "Unapproved Absence"]).nullable().optional(),
      awayNotes:           z.string().nullable().optional(),
      staffInitials:       z.string().max(10).nullable().optional(),
      attestationAccepted: z.boolean().default(false),
    }).parse(i)
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!supabase || !userId) return null;
    await requireOrgMembership(supabase, userId, data.organizationId, "staff");
    if (data.presenceStatus === "Away" && data.awayCategory === "Hospitalization" && !data.awayNotes?.trim()) {
      throw new Error("Elaborate on the hospitalization (reason, hospital name, expected duration) before saving.");
    }
    const { error, data: row } = await supabase
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .from("hhs_monthly_attendance" as never)
      .upsert({
        organization_id:         data.organizationId,
        client_id:               data.clientId,
        record_date:             data.recordDate,
        presence_status:         data.presenceStatus,
        away_reason:             data.awayReason ?? null,
        away_category:           data.awayCategory ?? null,
        away_notes:              data.awayCategory === "Hospitalization" ? (data.awayNotes?.trim() ?? null) : null,
        staff_initials_signature: data.staffInitials ?? null,
        attestation_accepted:    data.attestationAccepted,
        provider_id:             userId,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as never, { onConflict: "client_id,record_date" })
    if (error) throw new Error(error.message);
    return row;
  });

export const listAttendance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({
      organizationId: z.string().uuid(),
      monthStart:     z.string(),
      monthEnd:       z.string(),
    }).parse(i)
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    if (!supabase || !context.userId) return [];
    const { data: rows, error } = await supabase
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .from("hhs_monthly_attendance" as never)
      .select("*")
      .eq("organization_id", data.organizationId)
      .gte("record_date", data.monthStart)
      .lte("record_date", data.monthEnd);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

// ---------- PRN Forms ----------
export const savePrnForm = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({
      kind:           z.string(),
      organizationId: z.string().uuid(),
      clientId:       z.string().uuid(),
      payload:        z.record(z.unknown()),
    }).parse(i)
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!supabase || !userId) return null;
    await requireOrgMembership(supabase, userId, data.organizationId, "staff");
    const { error, data: row } = await supabase
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .from("submitted_forms" as never)
      .insert({
        organization_id: data.organizationId,
        user_id:         userId,
        client_id:       data.clientId,
        form_type:       data.kind,
        payload:         data.payload,
        occurred_at:     new Date().toISOString(),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as never)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

// ---------- Incident Reports ----------
export const saveIncidentReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({
      organizationId:       z.string().uuid(),
      clientId:             z.string().uuid(),
      occurredAt:           z.string(),
      incidentAddress:      z.string().nullable().optional(),
      individualsInvolved:  z.array(z.string()).default([]),
      incidentCategories:   z.array(z.string()).default([]),
      incidentTypeOther:    z.string().nullable().optional(),
      description:          z.string().min(1),
      narrativeBefore:      z.string().nullable().optional(),
      narrativeDuring:      z.string().nullable().optional(),
      narrativeAfter:       z.string().nullable().optional(),
      guardianNotified:     z.boolean().nullable().optional(),
      guardianContactMethod: z.string().nullable().optional(),
      guardianContactAt:    z.string().nullable().optional(),
      guardianResponse:     z.string().nullable().optional(),
      protectiveActions:    z.string().nullable().optional(),
    }).parse(i)
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!supabase || !userId) return null;
    await requireOrgMembership(supabase, userId, data.organizationId, "staff");
    const { error, data: row } = await supabase
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .from("hhs_incident_reports" as never)
      .insert({
        organization_id:        data.organizationId,
        client_id:              data.clientId,
        reported_by:            userId,
        occurred_at:            data.occurredAt,
        incident_address:       data.incidentAddress ?? null,
        individuals_involved:   data.individualsInvolved,
        incident_categories:    data.incidentCategories,
        incident_type_other:    data.incidentTypeOther ?? null,
        description:            data.description,
        narrative_before:       data.narrativeBefore ?? null,
        narrative_during:       data.narrativeDuring ?? null,
        narrative_after:        data.narrativeAfter ?? null,
        guardian_notified:      data.guardianNotified ?? null,
        guardian_contact_method: data.guardianContactMethod ?? null,
        guardian_contact_at:    data.guardianContactAt ?? null,
        guardian_response:      data.guardianResponse ?? null,
        protective_actions:     data.protectiveActions ?? null,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as never)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

// ---------- Preserved listing helpers (restored to keep imports working) ----------
export const listEmarLogs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => OrgInput.parse(i))
  .handler(async ({ data, context }) => {
    if (!context.supabase || !context.userId) return [];
    const { data: rows, error } = await context.supabase
      .from("emar_logs")
      .select("*")
      .eq("organization_id", data.organizationId)
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const listPrnForms = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => OrgInput.parse(i))
  .handler(async ({ data, context }) => {
    if (!context.supabase || !context.userId) {
      return { medical: [], summary: [], inventory: [], drill: [], transfer: [] };
    }
    const sb = context.supabase;
    const [med, sum, inv, dr, tr] = await Promise.all([
      sb.from("hhs_medical_logs" as never).select("*").eq("organization_id", data.organizationId).order("created_at", { ascending: false }).limit(200),
      sb.from("hhs_monthly_summaries" as never).select("*").eq("organization_id", data.organizationId).order("created_at", { ascending: false }).limit(200),
      sb.from("hhs_client_inventories" as never).select("*").eq("organization_id", data.organizationId).order("created_at", { ascending: false }).limit(200),
      sb.from("hhs_evacuation_drills" as never).select("*").eq("organization_id", data.organizationId).order("created_at", { ascending: false }).limit(200),
      sb.from("hhs_transfer_logs" as never).select("*").eq("organization_id", data.organizationId).order("created_at", { ascending: false }).limit(200),
    ]);
    return {
      medical: med.data ?? [],
      summary: sum.data ?? [],
      inventory: inv.data ?? [],
      drill: dr.data ?? [],
      transfer: tr.data ?? [],
    };
  });

export const listHhsIncidents = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => OrgInput.parse(i))
  .handler(async ({ data, context }) => {
    if (!context.supabase || !context.userId) return [];
    const { data: rows, error } = await context.supabase
      .from("hhs_incident_reports" as never)
      .select("*")
      .eq("organization_id", data.organizationId)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const markIncidentFiled = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({
      incidentId: z.string().uuid(),
      upiReferenceNumber: z.string().min(1).max(100),
    }).parse(i)
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!supabase || !userId) return { ok: false };
    // Resolve the incident's org so we can verify caller membership before mutating.
    const { data: incident, error: lookupErr } = await supabase
      .from("hhs_incident_reports" as never)
      .select("organization_id")
      .eq("id", data.incidentId)
      .maybeSingle();
    if (lookupErr || !incident) throw new Error("Incident not found");
    await requireOrgMembership(
      supabase,
      userId,
      (incident as { organization_id: string }).organization_id,
      "staff",
    );
    const { error } = await supabase
      .from("hhs_incident_reports" as never)
      .update({
        status: "upi_filed",
        upi_reference_number: data.upiReferenceNumber,
        upi_filed_at: new Date().toISOString(),
        upi_filed_by: userId,
      } as never)
      .eq("id", data.incidentId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
