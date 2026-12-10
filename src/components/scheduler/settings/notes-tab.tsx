// Settings › Notes (B18): the agency's one note minimum, words per resident
// per shift, used by home-shift notes, the 1:1 clock-out note and the
// host-home daily note. Owner saves (saveAgencySettings); under 5 is refused
// with the reason before anything is sent. Each check reads the saved value
// when it runs, so a shift checked after saving uses the new number.
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { noteMinimumProblem, noteMinWordsOf } from "@/lib/note-minimum";
import { saveAgencySettings } from "@/lib/scheduler/settings/settings-save.functions";
import { Panel, SettingRow, useSettings } from "./settings-controls";
import { READ_ONLY_REASON } from "./settings-format";

export function NotesTab() {
  const { data, orgId, canEdit, save } = useSettings();
  const fn = useServerFn(saveAgencySettings);
  const qc = useQueryClient();
  const saved = noteMinWordsOf(data.agency);
  const [value, setValue] = useState(String(saved));
  const n = Number(value);
  const problem = value.trim() === "" ? "Enter a number of words." : noteMinimumProblem(n);
  const off = !canEdit ? READ_ONLY_REASON : problem;
  return (
    <Panel
      title="Note minimums"
      sub="Staff can't clock out until each person's section reaches the minimum, or they say they didn't support them, or a supervisor overrides. Agency-wide."
      action={
        <Button
          className="min-h-11"
          disabled={!!off || n === saved}
          title={off ?? undefined}
          onClick={() =>
            void save(async () => {
              await fn({ data: { organizationId: orgId, patch: { note_min_words: n } } });
              void qc.invalidateQueries({ queryKey: ["note-min-words", orgId] });
            }, "Minimums saved")
          }
        >
          Save minimums
        </Button>
      }
    >
      <SettingRow
        label={<label htmlFor="note-min-words">Words per resident per shift</label>}
        hint="Home-shift notes, the 1:1 clock-out note and the host-home daily note all use it. Applies to clock-outs after you save."
      >
        <Input
          id="note-min-words"
          type="number"
          inputMode="numeric"
          min={5}
          className="min-h-11 w-24"
          value={value}
          readOnly={!canEdit}
          aria-describedby={problem ? "note-min-problem" : undefined}
          onChange={(e) => setValue(e.target.value)}
        />
      </SettingRow>
      {canEdit && problem && (
        <p id="note-min-problem" role="alert" className="pb-2 text-sm text-[var(--hive-danger)]">
          {problem}
        </p>
      )}
    </Panel>
  );
}
