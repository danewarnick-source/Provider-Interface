-- PHASE B — apply only after the overdue cleanups PR is on main
-- Every staff assignment names at least one code (the explicit-codes change,
-- Sept 28). Replaces 20260928190100: its backfill UPDATE matched no rows on
-- Dec 10 and read clients.job_code / authorized_dspd_codes, which the next file
-- drops, so it is gone. Runs before 20261211000500.
-- Rows that still list no code (Dec 10: one test assignment) are never
-- deleted; while any remain the constraint stays NOT VALID (new and updated
-- rows are still checked) and a NOTICE says how many.

alter table public.staff_assignments
  drop constraint if exists staff_assignments_codes_required;

alter table public.staff_assignments
  add constraint staff_assignments_codes_required
  check (service_codes is not null and cardinality(service_codes) >= 1)
  not valid;

do $$
declare
  leftover integer;
begin
  select count(*) into leftover
  from public.staff_assignments
  where service_codes is null or cardinality(service_codes) = 0;

  if leftover = 0 then
    alter table public.staff_assignments validate constraint staff_assignments_codes_required;
  else
    raise notice 'staff_assignments_codes_required left NOT VALID: % row(s) list no code.', leftover;
  end if;
end $$;
