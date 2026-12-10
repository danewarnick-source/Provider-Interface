-- B12: a team member may confirm their own published shift (sets confirmed_at). Nothing else changes.
CREATE OR REPLACE FUNCTION public.scheduled_shifts_staff_update_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_allowed text[] := ARRAY['status','notes','staff_id','claim_requested_by','published','updated_at','confirmed_at'];
BEGIN
  IF v_uid IS NULL OR public.is_org_admin_or_manager(OLD.organization_id, v_uid) THEN
    RETURN NEW;
  END IF;
  -- discharge_client cancels the client's future shifts (status only).
  IF current_setting('hive.client_discharge', true) = 'on'
     AND NEW.status = 'cancelled'
     AND (to_jsonb(NEW) - ARRAY['status','updated_at']) = (to_jsonb(OLD) - ARRAY['status','updated_at']) THEN
    RETURN NEW;
  END IF;
  -- Non-admin: only claim / respond / confirm columns may change.
  IF (to_jsonb(NEW) - v_allowed) IS DISTINCT FROM (to_jsonb(OLD) - v_allowed) THEN
    RAISE EXCEPTION 'Only admins/managers can edit shift details' USING ERRCODE = '42501';
  END IF;
  -- Assignment is admin/manager-only. Staff request open shifts via claim_requested_by and wait for approval.
  IF NEW.staff_id IS DISTINCT FROM OLD.staff_id THEN
    RAISE EXCEPTION 'Only admins/managers can assign shifts; submit a claim for approval instead' USING ERRCODE = '42501';
  END IF;
  IF NEW.published IS DISTINCT FROM OLD.published THEN
    RAISE EXCEPTION 'Only admins/managers can publish shifts' USING ERRCODE = '42501';
  END IF;
  -- Confirm: only the assigned team member, only on a published shift.
  IF NEW.confirmed_at IS DISTINCT FROM OLD.confirmed_at
     AND NOT (OLD.staff_id = v_uid AND OLD.published) THEN
    RAISE EXCEPTION 'Only the assigned team member can confirm a published shift' USING ERRCODE = '42501';
  END IF;
  -- claim_requested_by may only be set to the caller when no claim is pending, or cleared by the claimant.
  IF NEW.claim_requested_by IS DISTINCT FROM OLD.claim_requested_by
     AND NOT ((NEW.claim_requested_by = v_uid AND OLD.claim_requested_by IS NULL)
              OR (NEW.claim_requested_by IS NULL AND OLD.claim_requested_by = v_uid)) THEN
    RAISE EXCEPTION 'Staff may only request a claim for themselves on an unclaimed shift' USING ERRCODE = '42501';
  END IF;
  -- On an unassigned shift a non-admin may only change the claim.
  IF OLD.staff_id IS NULL
     AND (NEW.status IS DISTINCT FROM OLD.status OR NEW.notes IS DISTINCT FROM OLD.notes) THEN
    RAISE EXCEPTION 'Only admins/managers can change an unassigned shift; submit a claim instead' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;
