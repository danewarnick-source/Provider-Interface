// Manual timesheet entry — an admin logging a missed clock-in/out on behalf of
// a staff member (Documentation › Records). It is Scheduler › Time's addPunch
// (time.functions.ts: approved, marked Manual_Entry so it's never confused
// with a GPS punch, the shared rules run). A team member's own missed punch is
// My Schedule › Me (addMissedPunch), and waits for the lead's review.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, PlusCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { EVV_SERVICE_CODES } from "@/lib/evv-codes";
import { toast } from "sonner";
import { addPunch } from "@/lib/scheduler/time.functions";
import { toastRuleWarnings } from "@/components/scheduler/shared/rule-warnings";

type StaffOption = { value: string; label: string };

export function ManualTimesheetDialog({
  organizationId, staffOptions,
}: {
  organizationId: string;
  /** Every staff member to choose from. */
  staffOptions: StaffOption[];
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [staffId, setStaffId] = useState("");
  const [clientId, setClientId] = useState("");
  const [svc, setSvc] = useState("");
  const [clockIn, setClockIn] = useState("");
  const [clockOut, setClockOut] = useState("");
  const [reason, setReason] = useState("");
  const addAsAdmin = useServerFn(addPunch);

  const clientsQ = useQuery({
    enabled: open && !!organizationId,
    queryKey: ["manual-entry-clients", organizationId],
    queryFn: async () => {
      const { data } = await supabase
        .from("clients")
        .select("id, first_name, last_name")
        .is("deleted_at", null)
        .eq("organization_id", organizationId)
        .order("last_name");
      return (data ?? []) as Array<{ id: string; first_name: string | null; last_name: string | null }>;
    },
  });

  const reset = () => {
    setStaffId("");
    setClientId(""); setSvc(""); setClockIn(""); setClockOut(""); setReason("");
  };

  const create = useMutation({
    mutationFn: async () => {
      if (!staffId) throw new Error("Choose the staff member this entry is for.");
      if (!clientId) throw new Error("Choose a client.");
      if (!svc) throw new Error("Choose a service code.");
      if (!clockIn) throw new Error("Enter a clock-in time.");
      if (!clockOut) throw new Error("Enter a clock-out time.");
      const inIso = new Date(clockIn).toISOString();
      const outIso = new Date(clockOut).toISOString();
      if (new Date(outIso).getTime() <= new Date(inIso).getTime()) {
        throw new Error("Clock-out must be after clock-in.");
      }
      if (!reason.trim()) throw new Error("Explain why this entry is being added manually (e.g. missed clock-out).");
      const r = await addAsAdmin({
        data: {
          organization_id: organizationId,
          staff_id: staffId,
          client_id: clientId,
          service_code: svc,
          clock_in: inIso,
          clock_out: outIso,
          reason: reason.trim(),
        },
      });
      toastRuleWarnings(r);
    },
    onSuccess: () => {
      toast.success("Manual timesheet entry added.");
      qc.invalidateQueries({ queryKey: ["records"] });
      setOpen(false);
      reset();
    },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" className="gap-2">
          <PlusCircle className="h-4 w-4" /> Add timesheet manually
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Add a manual timesheet</DialogTitle>
          <DialogDescription>
            This creates a real record, clearly marked as manually entered so it's never confused with a GPS-verified EVV punch.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div>
            <Label>Staff member</Label>
            <Select value={staffId} onValueChange={setStaffId}>
              <SelectTrigger><SelectValue placeholder="Select staff" /></SelectTrigger>
              <SelectContent>
                {staffOptions.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Client</Label>
            <Select value={clientId} onValueChange={setClientId}>
              <SelectTrigger><SelectValue placeholder="Select client" /></SelectTrigger>
              <SelectContent>
                {(clientsQ.data ?? []).map((c) => (
                  <SelectItem key={c.id} value={c.id}>{`${c.first_name ?? ""} ${c.last_name ?? ""}`.trim()}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Service code</Label>
            <Select value={svc} onValueChange={setSvc}>
              <SelectTrigger><SelectValue placeholder="Select code" /></SelectTrigger>
              <SelectContent>
                {EVV_SERVICE_CODES.map((c) => (
                  <SelectItem key={c.code} value={c.code}>{c.code} — {c.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Clock in</Label>
              <Input type="datetime-local" value={clockIn} onChange={(e) => setClockIn(e.target.value)} />
            </div>
            <div>
              <Label>Clock out</Label>
              <Input type="datetime-local" value={clockOut} onChange={(e) => setClockOut(e.target.value)} />
            </div>
          </div>
          <div>
            <Label>Reason this is manual (required)</Label>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              placeholder="e.g. I forgot to clock in — I actually arrived at 9:05 AM."
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={() => create.mutate()} disabled={create.isPending}>
            {create.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add entry"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
