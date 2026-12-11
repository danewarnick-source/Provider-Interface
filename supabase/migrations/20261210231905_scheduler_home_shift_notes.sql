-- B14 + B18 (Dane, Dec 10).
-- 1) Home-shift punches: RHS home staff clock in and out on the home shift.
--    Same punch table (so Scheduler › Time shows them), entry type Home_Shift,
--    linked to the shift, with no client and no Medicaid IDs (RHS is not EVV).
ALTER TABLE public.evv_timesheets DROP CONSTRAINT evv_timesheets_shift_entry_type_check;
ALTER TABLE public.evv_timesheets ADD CONSTRAINT evv_timesheets_shift_entry_type_check
  CHECK (shift_entry_type = ANY (ARRAY['Client_Profile_Pass','General_Sidebar_Unscheduled','Day_Program_Attendance','Historical_Import','Manual_Entry','Home_Shift']));
ALTER TABLE public.evv_timesheets
  ALTER COLUMN client_id DROP NOT NULL,
  ALTER COLUMN utah_medicaid_provider_id DROP NOT NULL,
  ALTER COLUMN utah_medicaid_member_id DROP NOT NULL;
ALTER TABLE public.evv_timesheets ADD CONSTRAINT evv_timesheets_client_unless_home_shift
  CHECK (
    CASE WHEN shift_entry_type = 'Home_Shift'
      THEN scheduled_shift_id IS NOT NULL
      ELSE client_id IS NOT NULL AND utah_medicaid_provider_id IS NOT NULL AND utah_medicaid_member_id IS NOT NULL
    END
  );
COMMENT ON CONSTRAINT evv_timesheets_client_unless_home_shift ON public.evv_timesheets IS
  'B14: only a Home_Shift punch (RHS home shift, payroll not EVV) may omit the client and Medicaid IDs; it must link its shift.';

-- 2) Home-shift notes are daily_logs rows, one per resident per entry.
ALTER TABLE public.daily_logs
  ADD COLUMN entry_kind text,
  ADD COLUMN scheduled_shift_id uuid REFERENCES public.scheduled_shifts(id) ON DELETE RESTRICT,
  ADD COLUMN goal_id uuid REFERENCES public.client_goals(id) ON DELETE RESTRICT,
  ADD COLUMN group_id uuid,
  ADD COLUMN original_text text;
ALTER TABLE public.daily_logs
  ADD CONSTRAINT daily_logs_entry_kind_check CHECK (entry_kind IS NULL OR entry_kind IN ('goal','other','group','not_supported')),
  ADD CONSTRAINT daily_logs_goal_only_goal_kind CHECK (goal_id IS NULL OR entry_kind = 'goal'),
  ADD CONSTRAINT daily_logs_group_only_group_kind CHECK ((group_id IS NULL) = (entry_kind IS DISTINCT FROM 'group'));
COMMENT ON COLUMN public.daily_logs.entry_kind IS 'B14 home-shift entries: goal | other | group | not_supported (narrative = the reason). Null = a host-home daily note.';
COMMENT ON COLUMN public.daily_logs.group_id IS 'Links the per-resident copies of one group activity.';
COMMENT ON COLUMN public.daily_logs.original_text IS 'The text before a sent-back entry was fixed; kept on record.';
CREATE INDEX idx_daily_logs_shift ON public.daily_logs (scheduled_shift_id) WHERE scheduled_shift_id IS NOT NULL;

-- 3) B18: one agency note minimum for every staff note.
ALTER TABLE public.org_shift_behavior_settings
  ADD COLUMN note_min_words integer NOT NULL DEFAULT 20;
ALTER TABLE public.org_shift_behavior_settings
  ADD CONSTRAINT org_shift_behavior_settings_note_min_words_check CHECK (note_min_words BETWEEN 5 AND 500);
COMMENT ON COLUMN public.org_shift_behavior_settings.note_min_words IS 'B18: words per client per shift for every staff note (home shifts, 1:1 clock-out, host-home daily notes). Owner sets it.';
