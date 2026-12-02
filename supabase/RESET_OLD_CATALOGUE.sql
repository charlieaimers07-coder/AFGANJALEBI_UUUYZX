-- LEO: one-time clean catalogue reset.
-- This deletes ALL existing batch content, folder rows and batch access grants.
-- It does NOT delete student accounts, profiles, admin roles, or auth users.
-- Run only if you intentionally want to start with an empty catalogue.

begin;

delete from public.student_batch_access;
delete from public.batches;
delete from public.course_folders;

commit;
