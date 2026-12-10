-- PHASE B — apply only after the overdue cleanups PR is on main
-- The 21 backup tables from the Sept 28 training and unused-tables cleanups.
-- Nothing reads them (no code, views, functions, policies, triggers or FKs).
-- Their few per-person training rows are test data (Dane, Dec 10: drop, no export).
drop table if exists public._backup_20260928_certifications;
drop table if exists public._backup_20260928_course_assignments;
drop table if exists public._backup_20260928_course_modules;
drop table if exists public._backup_20260928_courses;
drop table if exists public._backup_20260928_hive_training_auto_renew_settings;
drop table if exists public._backup_20260928_lesson_progress;
drop table if exists public._backup_20260928_lesson_quiz_attempts;
drop table if exists public._backup_20260928_lessons;
drop table if exists public._backup_20260928_program_courses;
drop table if exists public._backup_20260928_training_assets_objects;
drop table if exists public._backup_20260928_training_checklist_mappings;
drop table if exists public._backup_20260928_training_modules;
drop table if exists public._backup_20260928_training_programs;
drop table if exists public._backup_20260928_training_topics;
drop table if exists public._backup_20260928_user_training_progress;
drop table if exists public.celebration_acknowledgements_backup_20260928b;
drop table if exists public.celebration_events_backup_20260928b;
drop table if exists public.hive_training_course_modules_backup_20260928b;
drop table if exists public.nectar_code_activations_backup_20260928b;
drop table if exists public.shift_templates_backup_20260928b;
drop table if exists public.whiteboard_notes_backup_20260928b;
