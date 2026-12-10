// The pieces of a Needs you row (B5): the tag colours, the fix buttons (a
// button the viewer can't use is disabled and says why underneath) and the
// row itself (clickable when it opens something). needs-row.tsx decides which
// buttons each kind gets.
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

export const TAG_COLOR = {
  crit: "text-[var(--hive-danger)]",
  warn: "text-[var(--hive-gold)]",
  info: "text-[var(--hive-info)]",
} as const;

export type Act = { label: string; onClick: () => void; off?: string | null };

export function Actions({ acts, busy }: { acts: Act[]; busy: boolean }) {
  const reasons = [...new Set(acts.map((a) => a.off).filter(Boolean))];
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap gap-2">
        {acts.map((a, n) => {
          const variant = n === 0 ? "default" : "outline";
          return (
            <Button
              key={a.label}
              variant={variant}
              className="min-h-11"
              disabled={busy || !!a.off}
              title={a.off ?? undefined}
              onClick={(e) => {
                e.stopPropagation();
                a.onClick();
              }}
            >
              {a.label}
            </Button>
          );
        })}
      </div>
      {reasons.map((r) => (
        <p key={r} className="text-xs text-[var(--hive-text-muted)]">
          {r}
        </p>
      ))}
    </div>
  );
}

export function Row({
  tag,
  title,
  why,
  onOpen,
  children,
}: {
  tag: ReactNode;
  title: string;
  why: string;
  onOpen?: () => void;
  children: ReactNode;
}) {
  return (
    <li
      onClick={onOpen}
      className={`grid gap-2 border-t border-[var(--hive-border)] px-4 py-3 first:border-t-0 md:grid-cols-[140px_1fr_1fr_minmax(260px,auto)] md:items-start ${onOpen ? "cursor-pointer hover:bg-[var(--hive-hover)]" : ""}`}
    >
      <div>{tag}</div>
      <b className="text-sm">{title}</b>
      <p className="text-sm text-[var(--hive-text-muted)]">{why}</p>
      <div className="space-y-2">{children}</div>
    </li>
  );
}
