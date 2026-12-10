-- A confirmed shift needs confirming again when its person, time, place or
-- service changes (Dane, Dec 10). One trigger covers every save path.
CREATE OR REPLACE FUNCTION public.scheduled_shifts_reconfirm_after_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF OLD.confirmed_at IS NOT NULL
     AND NEW.confirmed_at IS NOT DISTINCT FROM OLD.confirmed_at
     AND (NEW.staff_id IS DISTINCT FROM OLD.staff_id
          OR NEW.starts_at IS DISTINCT FROM OLD.starts_at
          OR NEW.ends_at IS DISTINCT FROM OLD.ends_at
          OR NEW.client_id IS DISTINCT FROM OLD.client_id
          OR NEW.team_id IS DISTINCT FROM OLD.team_id
          OR NEW.service_code IS DISTINCT FROM OLD.service_code) THEN
    NEW.confirmed_at := NULL;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_scheduled_shifts_reconfirm_after_change ON public.scheduled_shifts;
CREATE TRIGGER trg_scheduled_shifts_reconfirm_after_change
  BEFORE UPDATE ON public.scheduled_shifts
  FOR EACH ROW EXECUTE FUNCTION public.scheduled_shifts_reconfirm_after_change();

REVOKE ALL ON FUNCTION public.scheduled_shifts_reconfirm_after_change() FROM PUBLIC, anon, authenticated;
