-- B20 (Dane, Dec 11): delete the never-published SLH/SLN drafts from the Aug 31 import,
-- and lock approved daily notes in the database.

-- 1. The 198 never-published SLH/SLN drafts. Only drafts with nothing attached are removed.
delete from public.scheduled_shifts s
where s.service_code in ('SLH','SLN')
  and s.published = false
  and s.status = 'draft'
  and not exists (select 1 from public.evv_timesheets e where e.scheduled_shift_id = s.id)
  and not exists (select 1 from public.daily_logs d where d.scheduled_shift_id = s.id)
  and not exists (select 1 from public.shift_changes c where c.shift_id = s.id)
  and not exists (select 1 from public.callout_escalation_events x where x.scheduled_shift_id = s.id)
  and not exists (select 1 from public.shift_callouts x where x.scheduled_shift_id = s.id)
  and not exists (select 1 from public.shift_reports x where x.scheduled_shift_id = s.id)
  and not exists (select 1 from public.shift_swap_requests x where x.shift_id = s.id)
  and not exists (select 1 from public.emar_logs x where x.scheduled_shift_id = s.id)
  and not exists (select 1 from public.scheduled_shifts k where k.parent_shift_id = s.id);

-- 2. An approved daily note can't be changed or deleted by a signed-in user.
-- Later changes are amendments on daily_note_reviews. Server code using the service role is not blocked.
create or replace function public.daily_logs_lock_after_approval()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.status = 'approved' and coalesce(auth.role(), '') in ('authenticated', 'anon') then
    raise exception 'This note is approved and locked. Add an amendment on the daily note instead.'
      using errcode = 'P0001';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_daily_logs_lock_after_approval on public.daily_logs;
create trigger trg_daily_logs_lock_after_approval
  before update or delete on public.daily_logs
  for each row execute function public.daily_logs_lock_after_approval();
