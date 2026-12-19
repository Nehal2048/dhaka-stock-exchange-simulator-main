BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '20s';
SET LOCAL lock_timeout = '2s';
SET LOCAL search_path = pg_catalog;

WITH roles AS (
 SELECT oid,rolname,rolinherit,rolsuper,rolcreaterole,rolcreatedb,rolreplication,rolbypassrls
 FROM pg_roles WHERE rolname IN ('postgres','authenticator','anon','authenticated','service_role','supabase_auth_admin','supabase_storage_admin')
), reachable AS (
 SELECT DISTINCT b.oid FROM roles a CROSS JOIN pg_roles b
 WHERE a.oid=b.oid OR pg_has_role(a.oid,b.oid,'MEMBER')
)
SELECT 'role' AS kind,r.rolname::text AS subject,to_jsonb(r)-'oid' AS details FROM roles r
UNION ALL
SELECT 'membership',m.member::regrole::text,jsonb_build_object(
 'target',m.roleid::regrole::text,'grantor',m.grantor::regrole::text,'admin',m.admin_option,
 'inherited',to_jsonb(m)->'inherit_option','set_role',to_jsonb(m)->'set_option')
FROM pg_auth_members m WHERE m.roleid IN (SELECT oid FROM reachable) OR m.member IN (SELECT oid FROM reachable)
UNION ALL
SELECT 'effective_role_path',a.rolname::text,jsonb_build_object('target',b.rolname,
 'member',pg_has_role(a.oid,b.oid,'MEMBER'),'usage',pg_has_role(a.oid,b.oid,'USAGE'),
 'set_role',CASE WHEN current_setting('server_version_num')::int>=160000 THEN pg_has_role(a.oid,b.oid,'SET') END)
FROM roles a CROSS JOIN pg_roles b WHERE a.oid<>b.oid AND pg_has_role(a.oid,b.oid,'MEMBER')
UNION ALL
SELECT 'default_acl',a.defaclrole::regrole::text,jsonb_build_object(
 'schema',CASE WHEN a.defaclnamespace=0 THEN '(global)' ELSE n.nspname END,'kind',a.defaclobjtype,'acl',a.defaclacl)
FROM pg_default_acl a LEFT JOIN pg_namespace n ON n.oid=a.defaclnamespace
WHERE a.defaclnamespace=0 OR n.nspname IN ('public','auth','storage','f17_private')
ORDER BY 1,2;

ROLLBACK;
