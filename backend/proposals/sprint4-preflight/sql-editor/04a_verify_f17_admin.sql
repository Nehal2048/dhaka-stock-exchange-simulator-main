-- Run once after 07 and again after 08. f17_admin_users changes signature.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '20s';
SET LOCAL lock_timeout = '2s';
SELECT p.oid::regprocedure AS signature, p.proowner::regrole AS owner, p.prosecdef, p.proconfig,
 has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute,
 has_function_privilege('service_role',p.oid,'EXECUTE') AS service_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE (n.nspname='public' AND (p.proname LIKE 'f17_admin_%'
 OR p.proname IN ('f17_can_access_own_account','f17_remove_timeout')))
 OR (n.nspname='f17_private' AND p.proname='require_admin')
ORDER BY 1;
ROLLBACK;
