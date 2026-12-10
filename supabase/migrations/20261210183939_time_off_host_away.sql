-- B7b host away → coverage (B7b-PLAN.md, Dane approved Dec 10).
-- A host's days away are the host's time off; one new type and one column. No new table.
ALTER TABLE public.time_off_requests DROP CONSTRAINT time_off_requests_type_check;
ALTER TABLE public.time_off_requests ADD CONSTRAINT time_off_requests_type_check
  CHECK (type = ANY (ARRAY['pto', 'sick', 'personal', 'unpaid', 'other', 'host_away']));

-- Why: records how a host's absence was handled (coverage shifts, or the residents stay
-- somewhere else); nothing else holds that. Null = not decided yet.
ALTER TABLE public.time_off_requests
  ADD COLUMN coverage text CHECK (coverage IN ('shifts', 'elsewhere'));
