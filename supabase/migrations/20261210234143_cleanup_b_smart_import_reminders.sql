-- PHASE B — apply only after the overdue cleanups PR is on main
-- Smart Import's "Finish setup" drafts and daily reminders. No code reads
-- import_subjects drafts, and the hook route this job calls,
-- /api/public/hooks/smart-import-reminders, was deleted from the app.
-- Replaces 20261007160000. Changes a pg_cron job: apply only on Dane's explicit OK.
-- No row is deleted.

-- 1. Discard the open client draft(s) (Dec 10: one, "Pcsp Rewrite", test data).
update public.import_subjects
   set discarded_at = now()
 where subject_type = 'client'
   and committed_at is null
   and discarded_at is null;

-- 2. Stop the daily job that POSTs to the deleted hook on the old staging host.
select cron.unschedule(jobid)
  from cron.job
 where jobname = 'smart-import-reminders';
