-- B16 + B17 (Dane, Dec 11): one row per client, per day, per code holds the
-- lead's review of that day's note: Nectar's marked draft (RHS), the lead's
-- summary, the approval (locks the day's entries) and later amendments.
-- Reason: no table holds a per-client-per-day review; daily_logs holds entries.
CREATE TABLE public.daily_note_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE RESTRICT,
  note_date date NOT NULL,
  service_code text NOT NULL,
  draft_text text,
  draft_source jsonb,
  drafted_at timestamptz,
  summary text,
  summary_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  summary_at timestamptz,
  approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at timestamptz,
  amendments jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT daily_note_reviews_one_per_day UNIQUE (organization_id, client_id, note_date, service_code),
  CONSTRAINT daily_note_reviews_code_upper CHECK (service_code = upper(service_code)),
  CONSTRAINT daily_note_reviews_approved_pair CHECK ((approved_by IS NULL) = (approved_at IS NULL)),
  CONSTRAINT daily_note_reviews_amendments_array CHECK (jsonb_typeof(amendments) = 'array')
);
COMMENT ON TABLE public.daily_note_reviews IS 'B17: the lead''s review of one client''s note for one day and code. Entries stay in daily_logs.';
COMMENT ON COLUMN public.daily_note_reviews.draft_text IS 'Nectar''s draft summary (marked as a draft in the UI); never the approved text by itself.';
COMMENT ON COLUMN public.daily_note_reviews.amendments IS 'After approval: [{at, by, by_name, reason, before, after}]. The approved text is never overwritten silently.';

CREATE INDEX idx_daily_note_reviews_day ON public.daily_note_reviews (organization_id, note_date);

CREATE TRIGGER daily_note_reviews_touch_updated_at BEFORE UPDATE ON public.daily_note_reviews
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Once approved, only amendments may change (summary/draft/approval are fixed).
CREATE OR REPLACE FUNCTION public.daily_note_reviews_lock_after_approval()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF OLD.approved_at IS NOT NULL AND (
       NEW.summary IS DISTINCT FROM OLD.summary
    OR NEW.draft_text IS DISTINCT FROM OLD.draft_text
    OR NEW.approved_at IS DISTINCT FROM OLD.approved_at
    OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
    OR NEW.client_id IS DISTINCT FROM OLD.client_id
    OR NEW.note_date IS DISTINCT FROM OLD.note_date
    OR NEW.service_code IS DISTINCT FROM OLD.service_code
    OR jsonb_array_length(NEW.amendments) < jsonb_array_length(OLD.amendments)) THEN
    RAISE EXCEPTION 'This note is approved; add an amendment instead' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;
CREATE TRIGGER daily_note_reviews_lock BEFORE UPDATE ON public.daily_note_reviews
  FOR EACH ROW EXECUTE FUNCTION public.daily_note_reviews_lock_after_approval();
REVOKE ALL ON FUNCTION public.daily_note_reviews_lock_after_approval() FROM PUBLIC, anon, authenticated;

ALTER TABLE public.daily_note_reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "documentation viewers read note reviews" ON public.daily_note_reviews
  FOR SELECT TO authenticated
  USING (
    public.access_has_category(organization_id, auth.uid(), 'documentation', 'view')
    AND public.access_can_see_client(client_id, auth.uid())
  );
CREATE POLICY "documentation editors add note reviews" ON public.daily_note_reviews
  FOR INSERT TO authenticated
  WITH CHECK (
    public.access_has_category(organization_id, auth.uid(), 'documentation', 'edit')
    AND public.access_can_see_client(client_id, auth.uid())
  );
CREATE POLICY "documentation editors change note reviews" ON public.daily_note_reviews
  FOR UPDATE TO authenticated
  USING (
    public.access_has_category(organization_id, auth.uid(), 'documentation', 'edit')
    AND public.access_can_see_client(client_id, auth.uid())
  )
  WITH CHECK (
    public.access_has_category(organization_id, auth.uid(), 'documentation', 'edit')
    AND public.access_can_see_client(client_id, auth.uid())
  );
-- No delete: reviews are records.
GRANT SELECT, INSERT, UPDATE ON public.daily_note_reviews TO authenticated;
