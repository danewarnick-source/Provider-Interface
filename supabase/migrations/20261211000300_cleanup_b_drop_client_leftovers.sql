-- PHASE B — apply only after the overdue cleanups PR is on main
-- Clients rebuild leftovers. client_notes is empty; the monthly budget rows
-- are test data (Dane, Dec 10). hrc_restriction_records.consent_text /
-- consent_signed_date are empty (signatures live in consent_signer_* / consent_at).
-- touch_updated_at_generic was used only by the meal and budget tables.

-- client_notes
drop policy if exists "clients editors insert notes" on public.client_notes;
drop policy if exists "clients editors read notes" on public.client_notes;
drop policy if exists "clients editors update notes" on public.client_notes;
drop table if exists public.client_notes;

-- client_budget_lines, then client_budgets (lines reference budgets)
drop trigger if exists client_budget_lines_touch on public.client_budget_lines;
drop policy if exists "Managers can delete budget lines" on public.client_budget_lines;
drop policy if exists "Managers can insert budget lines" on public.client_budget_lines;
drop policy if exists "Managers can update budget lines" on public.client_budget_lines;
drop policy if exists "Org members can view budget lines" on public.client_budget_lines;
drop table if exists public.client_budget_lines;
drop trigger if exists client_budgets_touch on public.client_budgets;
drop policy if exists "Managers can delete client budgets" on public.client_budgets;
drop policy if exists "Managers can insert client budgets" on public.client_budgets;
drop policy if exists "Managers can update client budgets" on public.client_budgets;
drop policy if exists "Org members can view client budgets" on public.client_budgets;
drop table if exists public.client_budgets;

drop function if exists public.touch_updated_at_generic();

-- Human Rights restriction: the old consent columns
alter table public.hrc_restriction_records
  drop column if exists consent_text,
  drop column if exists consent_signed_date;
