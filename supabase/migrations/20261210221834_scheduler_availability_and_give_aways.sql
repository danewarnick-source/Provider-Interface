-- B13 (Dane, Dec 10).
-- 1) staff_availability: a team member's standing availability (days they can't
--    work, every-other-weekend off, max hours a week). Owned by Team members;
--    the rule engine's outside-availability warning reads it. Takes effect at once.
CREATE TABLE public.staff_availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  staff_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  unavailable_weekdays smallint[] NOT NULL DEFAULT '{}',
  off_weekend_start date,
  max_hours_week numeric(5,2),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT staff_availability_one_per_person UNIQUE (organization_id, staff_id),
  CONSTRAINT staff_availability_weekdays_check CHECK (unavailable_weekdays <@ ARRAY[0,1,2,3,4,5,6]::smallint[]),
  CONSTRAINT staff_availability_off_weekend_saturday CHECK (off_weekend_start IS NULL OR extract(isodow FROM off_weekend_start) = 6),
  CONSTRAINT staff_availability_max_hours_check CHECK (max_hours_week IS NULL OR (max_hours_week > 0 AND max_hours_week <= 168))
);
COMMENT ON TABLE public.staff_availability IS 'B13: a team member''s standing availability. One row per person per org. Warn-only in the scheduler rules.';
COMMENT ON COLUMN public.staff_availability.unavailable_weekdays IS '0 = Sunday … 6 = Saturday.';
COMMENT ON COLUMN public.staff_availability.off_weekend_start IS 'A Saturday that starts an off weekend; every other weekend from it is off. Null = no off-weekend pattern.';

CREATE TRIGGER staff_availability_touch_updated_at BEFORE UPDATE ON public.staff_availability
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.staff_availability ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own or schedulers read availability" ON public.staff_availability
  FOR SELECT TO authenticated
  USING (
    (staff_id = auth.uid() AND public.is_org_member(organization_id, auth.uid()))
    OR public.is_org_admin_or_manager(organization_id, auth.uid())
    OR public.access_has_category(organization_id, auth.uid(), 'scheduling', 'view')
  );

CREATE POLICY "own or schedulers add availability" ON public.staff_availability
  FOR INSERT TO authenticated
  WITH CHECK (
    (staff_id = auth.uid() AND public.is_org_member(organization_id, auth.uid()))
    OR public.access_has_category(organization_id, auth.uid(), 'scheduling', 'edit')
  );

CREATE POLICY "own or schedulers change availability" ON public.staff_availability
  FOR UPDATE TO authenticated
  USING (
    (staff_id = auth.uid() AND public.is_org_member(organization_id, auth.uid()))
    OR public.access_has_category(organization_id, auth.uid(), 'scheduling', 'edit')
  )
  WITH CHECK (
    (staff_id = auth.uid() AND public.is_org_member(organization_id, auth.uid()))
    OR public.access_has_category(organization_id, auth.uid(), 'scheduling', 'edit')
  );
-- No delete: clearing availability is an update to empty values.

GRANT SELECT, INSERT, UPDATE ON public.staff_availability TO authenticated;

-- 2) Give-aways are swap requests with no coworker: kind + the part given away.
ALTER TABLE public.shift_swap_requests
  ADD COLUMN kind text NOT NULL DEFAULT 'swap',
  ADD COLUMN part_starts_at timestamptz,
  ADD COLUMN part_ends_at timestamptz;
ALTER TABLE public.shift_swap_requests
  ADD CONSTRAINT shift_swap_requests_kind_check CHECK (kind IN ('swap','give_away')),
  ADD CONSTRAINT shift_swap_requests_part_pair CHECK ((part_starts_at IS NULL) = (part_ends_at IS NULL)),
  ADD CONSTRAINT shift_swap_requests_part_order CHECK (part_starts_at IS NULL OR part_ends_at > part_starts_at),
  ADD CONSTRAINT shift_swap_requests_part_only_give_away CHECK (part_starts_at IS NULL OR kind = 'give_away'),
  ADD CONSTRAINT shift_swap_requests_give_away_no_partner CHECK (kind <> 'give_away' OR to_staff_id IS NULL);
COMMENT ON COLUMN public.shift_swap_requests.kind IS 'swap = to a named coworker (they accept first); give_away = to nobody, the lead splits or keeps.';
COMMENT ON COLUMN public.shift_swap_requests.part_starts_at IS 'Give-away of part of a shift: the part given away. Null = the whole shift.';
