-- Verify the new restrictions, then compare the full policy export with the pre-deployment capture.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '20s';
DO $verify$
DECLARE helper oid := to_regprocedure('public.f17_can_access_own_account()');
BEGIN
 IF helper IS NULL OR NOT EXISTS (
  SELECT FROM pg_policy WHERE polrelid='storage.objects'::regclass
    AND polname='f17_active_avatar_account' AND NOT polpermissive AND polcmd='*'
    AND polroles=ARRAY['authenticated'::regrole::oid] AND polqual IS NOT NULL AND polwithcheck IS NOT NULL
 ) OR NOT EXISTS (
  SELECT FROM pg_policy WHERE polrelid='public.profiles'::regclass
    AND polname='f17_active_own_profile' AND NOT polpermissive AND polcmd='r'
    AND polroles=ARRAY['authenticated'::regrole::oid] AND polqual IS NOT NULL
 ) OR NOT has_function_privilege('authenticated',helper,'EXECUTE') THEN
  RAISE EXCEPTION 'Expected F17 avatar/profile restriction or helper grant is missing';
 END IF;
END
$verify$;
SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check
FROM pg_policies WHERE (schemaname='storage' AND tablename='objects')
 OR (schemaname='public' AND tablename='profiles') ORDER BY 1,2,3;
ROLLBACK;
