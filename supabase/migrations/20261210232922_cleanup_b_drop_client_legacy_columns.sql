-- PHASE B — apply only after the overdue cleanups PR is on main
-- Clients rebuild Prompt 12: the flat client fields replaced by
-- client_contacts, clients.insurance / about_me / special_directions /
-- client_photo_url, client_plans + client_goals and client_billing_codes.
-- Checked Dec 10 client by client: every value is in its new home except one
-- test client's guardian, which Dane said to drop. Replaces
-- 20261006100300_clients_b_codes_copy_trigger_noop.sql.

-- 1. The trigger that copied active codes into clients.job_code / authorized_dspd_codes.
drop trigger if exists trg_sync_client_authorized_codes on public.client_billing_codes;
drop function if exists public.sync_client_authorized_codes_from_billing();

-- 2. The trigger that cleared the guardian_* columns for clients who are their own guardian.
drop trigger if exists clients_validate_guardian on public.clients;
drop function if exists public.validate_client_guardian();

-- 3. The old columns.
alter table public.clients
  drop column if exists guardian_name,
  drop column if exists guardian_phone,
  drop column if exists guardian_relationship,
  drop column if exists guardian_email,
  drop column if exists guardian_address,
  drop column if exists emergency_contact_name,
  drop column if exists emergency_contact_phone,
  drop column if exists emergency_contact_relationship,
  drop column if exists emergency_contact_address,
  drop column if exists emergency_contact_instructions,
  drop column if exists emergency_contact_2_name,
  drop column if exists emergency_contact_2_phone,
  drop column if exists emergency_contact_2_relationship,
  drop column if exists emergency_contact_2_address,
  drop column if exists emergency_contact_2_instructions,
  drop column if exists support_coordinator_name,
  drop column if exists support_coordinator_phone,
  drop column if exists support_coordinator_email,
  drop column if exists support_coordinator_company,
  drop column if exists primary_care_name,
  drop column if exists primary_care_phone,
  drop column if exists pcp_name,
  drop column if exists pcp_phone,
  drop column if exists prescriber_name,
  drop column if exists prescriber_phone,
  drop column if exists med_prescriber_name,
  drop column if exists med_prescriber_phone,
  drop column if exists psychiatrist_name,
  drop column if exists psychiatrist_phone,
  drop column if exists psychiatrist_address,
  drop column if exists neurologist_name,
  drop column if exists neurologist_phone,
  drop column if exists dentist_name,
  drop column if exists dentist_phone,
  drop column if exists dentist_address,
  drop column if exists specialist_name,
  drop column if exists specialist_phone,
  drop column if exists physician_address,
  drop column if exists residential_provider,
  drop column if exists day_program_provider,
  drop column if exists medical_insurance,
  drop column if exists private_insurance,
  drop column if exists medicare_number,
  drop column if exists preferred_activities,
  drop column if exists preferred_living,
  drop column if exists clinical_alert,
  drop column if exists pertinent_health_notes,
  drop column if exists dietary_needs,
  drop column if exists profile_photo_url,
  drop column if exists job_code,
  drop column if exists authorized_dspd_codes,
  drop column if exists pcsp_goals,
  drop column if exists plan_year,
  drop column if exists pcsp_expiration_date,
  drop column if exists pcsp_signed_date;

alter table public.client_specific_trainings
  drop column if exists goals;

-- 4. The old contact tables (every row is in client_contacts).
drop policy if exists "managers write emergency contacts" on public.client_emergency_contacts;
drop policy if exists "members read emergency contacts" on public.client_emergency_contacts;
drop table if exists public.client_emergency_contacts;
drop trigger if exists trg_ces_updated_at on public.client_external_services;
drop policy if exists "org admins manage external services" on public.client_external_services;
drop policy if exists "org members read external services" on public.client_external_services;
drop table if exists public.client_external_services;
