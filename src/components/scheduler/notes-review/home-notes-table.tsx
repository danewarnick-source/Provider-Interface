// One home's table on Review notes (B16): Client · Code · Written by ·
// Entries · Status · Open, and "Approve N ready", which approves only the
// Ready notes (Documentation edit). A row opens that client's daily note.
// Rows become cards under 640 px.
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CodeTag, Pill } from "@/components/scheduler/board/board-ui";
import { homeKindLabel, leadLabel } from "@/lib/homes/home-kind";
import { STATUS_LABEL, STATUS_TONE } from "@/lib/scheduler/note-review";
import { approveReadyNotes, type ReviewTableRow } from "@/lib/scheduler/note-review.functions";

export type ReviewHomeView = {
  id: string;
  name: string;
  kind: string;
  lead: string | null;
  rows: ReviewTableRow[];
};

const GRID =
  "sm:grid sm:grid-cols-[minmax(0,2fr)_64px_minmax(0,2fr)_64px_minmax(0,1.6fr)_88px] sm:items-center sm:gap-3";

export function HomeNotesTable({
  orgId,
  home,
  date,
  yesterday,
  canApprove,
}: {
  orgId: string;
  home: ReviewHomeView;
  date: string;
  yesterday: boolean;
  canApprove: boolean;
}) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const approveFn = useServerFn(approveReadyNotes);
  const ready = home.rows.filter((r) => r.status === "ready").length;
  const approve = useMutation({
    mutationFn: () => approveFn({ data: { organizationId: orgId, date, homeId: home.id } }),
    onSuccess: async (r) => {
      toast.success(`${r.count} note${r.count === 1 ? "" : "s"} approved`);
      await qc.invalidateQueries({ queryKey: ["review-notes", orgId] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "That didn't save. Try again."),
  });
  const open = (r: ReviewTableRow) =>
    void navigate({
      to: "/dashboard/daily-logs/$clientId/$date",
      params: { clientId: r.clientId, date },
      search: { code: r.code },
    });
  const why = !canApprove
    ? "Approving needs Documentation edit access."
    : ready === 0
      ? "No notes are ready."
      : undefined;

  return (
    <section className="space-y-3 rounded-xl border border-[var(--hive-border)] bg-[var(--hive-surface)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">{home.name}</h2>
          <p className="text-sm text-[var(--hive-text-muted)]">
            {homeKindLabel(home.kind)}
            {home.lead ? ` · ${leadLabel(home.kind)}: ${home.lead}` : ""} ·{" "}
            {yesterday ? "due today at noon" : "notes keep filling in until midnight"}
          </p>
        </div>
        <span title={why}>
          <Button
            className="min-h-11"
            disabled={!!why || approve.isPending}
            onClick={() => approve.mutate()}
          >
            Approve {ready} ready
          </Button>
        </span>
      </div>
      {home.rows.length === 0 ? (
        <p className="text-sm text-[var(--hive-text-muted)]">
          No one here has an active RHS or HHS code on this day.
        </p>
      ) : (
        <div role="table" aria-label={`${home.name} notes`} className="text-sm">
          <div
            role="row"
            className={`hidden text-xs font-semibold text-[var(--hive-text-muted)] ${GRID}`}
          >
            <span role="columnheader">Client</span>
            <span role="columnheader">Code</span>
            <span role="columnheader">Written by</span>
            <span role="columnheader">Entries</span>
            <span role="columnheader">Status</span>
            <span role="columnheader" className="sr-only">
              Open
            </span>
          </div>
          {home.rows.map((r) => (
            <div
              key={`${r.clientId}-${r.code}`}
              role="row"
              tabIndex={0}
              onClick={() => open(r)}
              onKeyDown={(e) => e.key === "Enter" && open(r)}
              className={`flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--hive-border)] py-3 hover:bg-[var(--hive-muted-surface)] ${GRID}`}
            >
              <b role="cell" className="min-w-0 truncate">
                {r.name}
              </b>
              <span role="cell">
                <CodeTag code={r.code} />
              </span>
              <span role="cell" className="min-w-0 basis-full truncate text-xs sm:basis-auto">
                {r.writtenBy.join(", ") || <span className="text-[var(--hive-text-muted)]">—</span>}
              </span>
              <span role="cell" className="tabular-nums">
                {r.entries}
                <span className="sm:hidden"> entries</span>
              </span>
              <span role="cell" className="min-w-0">
                <Pill tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Pill>
                {r.problem ? (
                  <span className="block truncate text-xs text-[var(--hive-text-muted)]">
                    {r.problem}
                  </span>
                ) : null}
              </span>
              <span role="cell" className="ml-auto sm:ml-0">
                <Button
                  variant="outline"
                  size="sm"
                  className="min-h-11"
                  onClick={(e) => {
                    e.stopPropagation();
                    open(r);
                  }}
                >
                  Open
                </Button>
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
