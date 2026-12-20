BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '20s';
SET LOCAL lock_timeout = '2s';
SET LOCAL search_path = pg_catalog;

-- Run after the inventory confirms these relations and columns.
SELECT (SELECT count(*) FROM public.simulator_settings) AS setting_rows,
 (SELECT max(starting_capital) FROM public.simulator_settings WHERE id) AS configured_capital,
 EXISTS (SELECT FROM public.profiles WHERE role='admin' AND NOT suspended) AS unbanned_admin_exists,
 EXISTS (SELECT FROM storage.buckets WHERE id='profile-avatars' AND NOT public) AS private_avatar_bucket_present;

ROLLBACK;
