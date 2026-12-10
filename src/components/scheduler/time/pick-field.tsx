// A labeled picker for the Add a punch dialog (add-punch-dialog.tsx): a
// native select with an empty first choice that says what to pick.
import { Label } from "@/components/ui/label";

const SELECT =
  "min-h-11 w-full rounded-md border border-[var(--hive-border)] bg-[var(--hive-surface)] px-3 text-sm";

export function PickField({
  id,
  label,
  empty,
  value,
  options,
  onChange,
  disabled,
  autoFocus,
}: {
  id: string;
  label: string;
  empty: string;
  value: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  onChange: (v: string) => void;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        autoFocus={autoFocus}
        disabled={disabled}
        className={SELECT}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{empty}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
