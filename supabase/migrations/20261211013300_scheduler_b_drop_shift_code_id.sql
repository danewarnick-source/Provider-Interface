-- PHASE B — apply only after the B20 PR (shift page reads service_code) is on main
-- scheduled_shifts.code_id duplicated service_code (all 21 set rows also had service_code).
alter table public.scheduled_shifts drop constraint if exists scheduled_shifts_code_id_fkey;
alter table public.scheduled_shifts drop column if exists code_id;
