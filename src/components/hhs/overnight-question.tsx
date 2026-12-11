// "[First name] stayed here overnight" on the host's daily note (HHS hub;
// Dane, Dec 11, Q2). Required yes / no. Yes marks that day Present, signed by
// the host, when the note saves (saveDailyRecord); no leaves the day without
// an overnight, so Review notes shows it as Missing info and it won't bill.
import { Button } from "@/components/ui/button";

export type OvernightAnswer = "yes" | "no" | null;

export function OvernightQuestion({
  firstName,
  value,
  onChange,
}: {
  firstName: string;
  value: OvernightAnswer;
  onChange: (v: "yes" | "no") => void;
}) {
  return (
    <div className="space-y-2 rounded-xl border p-3">
      <p className="text-sm font-semibold">{firstName} stayed here overnight</p>
      <p className="text-xs text-muted-foreground">
        Required. A day bills only when the overnight is confirmed.
      </p>
      <div className="grid grid-cols-2 gap-2">
        {(["yes", "no"] as const).map((v) => (
          <Button
            key={v}
            type="button"
            variant={value === v ? "default" : "outline"}
            className="h-12"
            aria-pressed={value === v}
            onClick={() => onChange(v)}
          >
            {v === "yes" ? "Yes" : "No"}
          </Button>
        ))}
      </div>
      {value === "no" ? (
        <p className="text-xs text-muted-foreground">
          The day is saved without an overnight. If they were away, mark it in Attendance.
        </p>
      ) : null}
    </div>
  );
}
