// Full-field record detail/edit view for Documentation > Records.
// Opened by clicking any row in the results table. The punch times are never
// edited here: "Fix this punch" (FixPunchForm, Scheduler › Time's fixPunch)
// saves an approved correction with a required reason, and the original
// clock-in/out, raw and rounded times stay as punched. The other fields are
// diffed field-by-field into edit_audit_history_log and stamp
// is_edited_by_admin / edited_by / edited_by_admin_name / edited_at.
//
// The manager/admin note (manager_note_text / manager_note_by /
// manager_note_by_name / manager_note_at) is a SEPARATE field from the
// caregiver's own shift_note_text — saved by its own mutation, never mixed
// into the audit diff or the caregiver's note.
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2, History, StickyNote, UserCog } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter,
} from "@/components/ui/sheet";
import { EVV_SERVICE_CODES, isEvvLockedCode } from "@/lib/evv-codes";
import { toast } from "sonner";
import {
  saveRecordFields, saveManagerNote as saveManagerNoteFields,
  type AuditEntry,
} from "@/lib/records-edit";
import { FixPunchForm } from "@/components/scheduler/time/fix-punch-form";
import { historyLines } from "@/lib/scheduler/punch-history";
import { fmtStamp } from "@/lib/scheduler/time-punches";

export type { AuditEntry };

export type RecordDetailRow = {
  id: string;
  staff_id: string;
  client_id: string;
  service_type_code: string;
  clock_in_timestamp: string;
  clock_out_timestamp: string | null;
  rounded_clock_in: string | null;
  rounded_clock_out: string | null;
  corrected_clock_in: string | null;
  corrected_clock_out: string | null;
  status: string | null;
  review_status: string | null;
  incident_flag: boolean | null;
  is_out_of_bounds: boolean | null;
  outside_geofence_reason: string | null;
  gps_in_bypassed: boolean | null;
  gps_in_bypass_reason: string | null;
  gps_out_bypassed: boolean | null;
  gps_out_bypass_reason: string | null;
  denial_reason: string | null;
  utah_medicaid_member_id: string | null;
  shift_note_text: string | null;
  goals_completed: string[] | null;
  shift_entry_type: string | null;
  import_source: string | null;
  is_edited_by_admin: boolean | null;
  edited_by_admin_name: string | null;
  edited_at: string | null;
  edit_audit_history_log: AuditEntry[] | null;
  manager_note_text: string | null;
  manager_note_by_name: string | null;
  manager_note_at: string | null;
  staff_name: string;
  client_name: string;
};

const STATUS_OPTIONS = ["Active", "Pending", "Approved", "Rejected", "Pending_Staff_Confirmation"];
const REVIEW_STATUS_OPTIONS = ["clean", "needs_review", "approved", "rejected"];

export function RecordDetailSheet({
  row, organizationId, onClose,
}: {
  row: RecordDetailRow | null;
  organizationId: string | undefined;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const { user } = useAuth();

  const [svc, setSvc] = useState("");
  const [fixing, setFixing] = useState(false);
  const [status, setStatus] = useState("");
  const [reviewStatus, setReviewStatus] = useState("");
  const [incidentFlag, setIncidentFlag] = useState(false);
  const [outOfBounds, setOutOfBounds] = useState(false);
  const [geofenceReason, setGeofenceReason] = useState("");
  const [gpsInBypassed, setGpsInBypassed] = useState(false);
  const [gpsInBypassReason, setGpsInBypassReason] = useState("");
  const [gpsOutBypassed, setGpsOutBypassed] = useState(false);
  const [gpsOutBypassReason, setGpsOutBypassReason] = useState("");
  const [denialReason, setDenialReason] = useState("");
  const [memberId, setMemberId] = useState("");
  const [shiftNote, setShiftNote] = useState("");
  const [goals, setGoals] = useState("");

  const [managerNote, setManagerNote] = useState("");

  useEffect(() => {
    if (!row) return;
    setSvc(row.service_type_code);
    setFixing(false);
    setStatus(row.status ?? "Active");
    setReviewStatus(row.review_status ?? "clean");
    setIncidentFlag(!!row.incident_flag);
    setOutOfBounds(!!row.is_out_of_bounds);
    setGeofenceReason(row.outside_geofence_reason ?? "");
    setGpsInBypassed(!!row.gps_in_bypassed);
    setGpsInBypassReason(row.gps_in_bypass_reason ?? "");
    setGpsOutBypassed(!!row.gps_out_bypassed);
    setGpsOutBypassReason(row.gps_out_bypass_reason ?? "");
    setDenialReason(row.denial_reason ?? "");
    setMemberId(row.utah_medicaid_member_id ?? "");
    setShiftNote(row.shift_note_text ?? "");
    setGoals((row.goals_completed ?? []).join(", "));
    setManagerNote(row.manager_note_text ?? "");
  }, [row]);

  const save = useMutation({
    mutationFn: async () => {
      if (!row) return;
      const adminName = (user?.user_metadata?.full_name as string | undefined) ?? user?.email ?? "Administrator";

      const newGoals = goals.split(",").map((g) => g.trim()).filter(Boolean);

      const result = await saveRecordFields({
        row,
        updates: {
          service_type_code: svc,
          status,
          review_status: reviewStatus,
          incident_flag: incidentFlag,
          is_out_of_bounds: outOfBounds,
          outside_geofence_reason: geofenceReason || null,
          gps_in_bypassed: gpsInBypassed,
          gps_in_bypass_reason: gpsInBypassReason || null,
          gps_out_bypassed: gpsOutBypassed,
          gps_out_bypass_reason: gpsOutBypassReason || null,
          denial_reason: denialReason || null,
          utah_medicaid_member_id: memberId,
          shift_note_text: shiftNote || null,
          goals_completed: newGoals,
        },
        adminName,
        userId: user?.id ?? null,
      });
      if (!result) {
        toast.info("No changes to save.");
        return "no_changes";
      }
      return "saved";
    },
    onSuccess: (result) => {
      if (result === "no_changes") return;
      toast.success("Record updated. Edit tracked with your name and timestamp.");
      qc.invalidateQueries({ queryKey: ["records"] });
      onClose();
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const saveManagerNote = useMutation({
    mutationFn: async () => {
      if (!row) return;
      const adminName = (user?.user_metadata?.full_name as string | undefined) ?? user?.email ?? "Administrator";
      await saveManagerNoteFields({
        rowId: row.id,
        managerNote,
        adminName,
        userId: user?.id ?? null,
      });
    },
    onSuccess: () => {
      toast.success("Manager note saved.");
      qc.invalidateQueries({ queryKey: ["records"] });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  if (!row) return null;
  const history = historyLines(row.edit_audit_history_log, () => "A team member");
  const isManualEntry = row.shift_entry_type === "Manual_Entry";

  return (
    <Sheet open={!!row} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle className="flex flex-wrap items-center gap-2">
            {row.staff_name} → {row.client_name}
            {isManualEntry && (
              <Badge variant="outline" className="gap-1 border-[var(--hive-ink)] text-[var(--hive-ink)]">
                <UserCog className="h-3 w-3" /> Manually entered
              </Badge>
            )}
          </SheetTitle>
          <SheetDescription>
            Fix this punch saves a correction with your reason; the original punch stays on record. Saving the other fields logs your name and the time to this record's audit trail.
          </SheetDescription>
        </SheetHeader>

        {(row.is_edited_by_admin || row.edited_by_admin_name) && (
          <div className="mt-3 rounded-md border border-amber-300 bg-amber-50/60 px-3 py-2 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
            Last edited by <span className="font-semibold">{row.edited_by_admin_name ?? "Administrator"}</span>
            {row.edited_at && <> on {new Date(row.edited_at).toLocaleString()}</>}.
          </div>
        )}

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label>Service code</Label>
            <Select value={svc} onValueChange={setSvc}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {EVV_SERVICE_CODES.map((c) => (
                  <SelectItem key={c.code} value={c.code}>{c.code} — {c.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {isEvvLockedCode(svc) && (
            <div className="sm:col-span-2 flex items-start gap-2 rounded-md border border-orange-300 bg-orange-50 px-3 py-2 text-xs text-orange-900 dark:border-orange-600 dark:bg-orange-950/40 dark:text-orange-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-500" />
              <span>
                <span className="font-semibold">EVV record ({svc}).</span> A punch fix updates PI's records but does <span className="font-semibold">not</span> amend data already transmitted to UEVV. The state's EVV record will continue to reflect the original GPS-captured times. Contact DHHS if the transmitted record needs correction.
              </span>
            </div>
          )}
          <div className="sm:col-span-2 space-y-2 rounded-md border border-border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm">
                <div>
                  <span className="font-semibold">Punch:</span> {fmtStamp(row.clock_in_timestamp)} –{" "}
                  {row.clock_out_timestamp ? fmtStamp(row.clock_out_timestamp) : "no clock-out"}
                </div>
                {(row.corrected_clock_in || row.corrected_clock_out) && (
                  <div className="text-xs text-muted-foreground">
                    Fix ({row.review_status ?? "clean"}): {row.corrected_clock_in ? fmtStamp(row.corrected_clock_in) : "—"} –{" "}
                    {row.corrected_clock_out ? fmtStamp(row.corrected_clock_out) : "—"}
                  </div>
                )}
              </div>
              {!fixing && organizationId && (
                <Button type="button" variant="outline" size="sm" onClick={() => setFixing(true)}>
                  Fix this punch
                </Button>
              )}
            </div>
            {fixing && organizationId && (
              <FixPunchForm orgId={organizationId} punch={row} compact onDone={() => setFixing(false)} />
            )}
          </div>
          <div>
            <Label>Status</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Review status</Label>
            <Select value={reviewStatus} onValueChange={setReviewStatus}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {REVIEW_STATUS_OPTIONS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2 pt-6">
            <Checkbox id="incident" checked={incidentFlag} onCheckedChange={(v) => setIncidentFlag(!!v)} />
            <Label htmlFor="incident" className="cursor-pointer font-normal">Incident flagged</Label>
          </div>
          <div className="flex items-center gap-2 pt-6">
            <Checkbox id="oob" checked={outOfBounds} onCheckedChange={(v) => setOutOfBounds(!!v)} />
            <Label htmlFor="oob" className="cursor-pointer font-normal">Out of geofence bounds</Label>
          </div>
          <div className="sm:col-span-2">
            <Label>Geofence variance reason</Label>
            <Textarea value={geofenceReason} onChange={(e) => setGeofenceReason(e.target.value)} rows={2} />
          </div>
          <div className="flex items-center gap-2">
            <Checkbox id="gpsin" checked={gpsInBypassed} onCheckedChange={(v) => setGpsInBypassed(!!v)} />
            <Label htmlFor="gpsin" className="cursor-pointer font-normal">GPS bypassed (clock-in)</Label>
          </div>
          <div>
            <Input placeholder="Bypass reason (clock-in)" value={gpsInBypassReason} onChange={(e) => setGpsInBypassReason(e.target.value)} />
          </div>
          <div className="flex items-center gap-2">
            <Checkbox id="gpsout" checked={gpsOutBypassed} onCheckedChange={(v) => setGpsOutBypassed(!!v)} />
            <Label htmlFor="gpsout" className="cursor-pointer font-normal">GPS bypassed (clock-out)</Label>
          </div>
          <div>
            <Input placeholder="Bypass reason (clock-out)" value={gpsOutBypassReason} onChange={(e) => setGpsOutBypassReason(e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <Label>Denial reason</Label>
            <Textarea value={denialReason} onChange={(e) => setDenialReason(e.target.value)} rows={2} />
          </div>
          <div>
            <Label>Utah Medicaid member ID</Label>
            <Input value={memberId} onChange={(e) => setMemberId(e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <Label>Goals completed (comma-separated)</Label>
            <Input value={goals} onChange={(e) => setGoals(e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <Label>Caregiver's shift note</Label>
            <Textarea value={shiftNote} onChange={(e) => setShiftNote(e.target.value)} rows={3} />
          </div>
        </div>

        {history.length > 0 && (
          <div className="mt-4 rounded-lg border border-amber-500/40 bg-amber-50/40 p-3 text-xs dark:bg-amber-500/5">
            <div className="mb-1 flex items-center gap-1 font-semibold text-amber-900 dark:text-amber-200">
              <History className="h-3 w-3" /> Edit history ({history.length})
            </div>
            <ul className="max-h-32 space-y-1 overflow-auto">
              {history.slice().reverse().map((h, i) => (
                <li key={i} className="text-[11px] text-amber-950 dark:text-amber-100">
                  {h.at ? `${fmtStamp(h.at)} · ` : ""}{h.text}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Manager/admin note — deliberately separate from shift_note_text above.
            Saved with its own mutation so it never overwrites, or gets
            overwritten by, the caregiver's own note. */}
        <div className="mt-5 space-y-2 rounded-lg border border-[var(--hive-ink)]/30 bg-[var(--hive-ink)]/5 p-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--hive-ink)]">
            <StickyNote className="h-3.5 w-3.5" /> Manager / admin note
          </div>
          <p className="text-[11px] text-muted-foreground">
            Internal note for admins/managers only — never shown to the caregiver, never merged with their shift note.
          </p>
          <Textarea
            value={managerNote}
            onChange={(e) => setManagerNote(e.target.value)}
            rows={3}
            placeholder="Anything you want on file about this record…"
          />
          {row.manager_note_by_name && row.manager_note_at && (
            <p className="text-[11px] text-muted-foreground">
              Last noted by <span className="font-medium">{row.manager_note_by_name}</span> on {new Date(row.manager_note_at).toLocaleString()}.
            </p>
          )}
          <div className="flex justify-end">
            <Button size="sm" variant="outline" onClick={() => saveManagerNote.mutate()} disabled={saveManagerNote.isPending}>
              {saveManagerNote.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Save manager note"}
            </Button>
          </div>
        </div>

        {isManualEntry && (
          <div className="mt-4 flex items-start gap-2 rounded-md border border-border bg-muted/30 p-2.5 text-[11px] text-muted-foreground">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            This record was entered manually (not captured by a live EVV punch). It is marked as such and excluded from being mistaken for a GPS-verified visit.
          </div>
        )}

        <SheetFooter className="mt-5">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save changes"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
