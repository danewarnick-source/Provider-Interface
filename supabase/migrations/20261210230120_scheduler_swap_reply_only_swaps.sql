-- B13: a coworker's swap reply never touches a give-away (those go to the lead).
CREATE OR REPLACE FUNCTION public.respond_to_swap_request(_request uuid, _accept boolean)
 RETURNS TABLE(id uuid, organization_id uuid, shift_id uuid, from_staff_id uuid, partner_status text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  r public.shift_swap_requests%ROWTYPE;
  uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT * INTO r FROM public.shift_swap_requests s WHERE s.id = _request FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Swap request not found'; END IF;
  IF NOT public.is_org_member(r.organization_id, uid) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF r.kind <> 'swap' THEN RAISE EXCEPTION 'This is a give-away; your lead decides it'; END IF;
  IF r.status <> 'pending' THEN RAISE EXCEPTION 'This swap is no longer open'; END IF;
  IF r.from_staff_id = uid THEN RAISE EXCEPTION 'You cannot respond to your own swap'; END IF;
  IF r.to_staff_id IS NOT NULL AND r.to_staff_id <> uid THEN
    RAISE EXCEPTION 'This swap was offered to someone else';
  END IF;
  IF r.partner_status <> 'pending' THEN RAISE EXCEPTION 'This swap was already answered'; END IF;

  IF _accept THEN
    UPDATE public.shift_swap_requests s
       SET to_staff_id = uid, partner_status = 'accepted', partner_responded_at = now(), updated_at = now()
     WHERE s.id = _request;
  ELSIF r.to_staff_id IS NULL THEN
    RETURN QUERY SELECT r.id, r.organization_id, r.shift_id, r.from_staff_id, 'pending'::text;
    RETURN;
  ELSE
    UPDATE public.shift_swap_requests s
       SET partner_status = 'declined', partner_responded_at = now(),
           status = 'denied', decided_by = uid, decided_at = now(), updated_at = now()
     WHERE s.id = _request;
  END IF;

  RETURN QUERY
    SELECT s.id, s.organization_id, s.shift_id, s.from_staff_id, s.partner_status
      FROM public.shift_swap_requests s WHERE s.id = _request;
END;
$function$;
