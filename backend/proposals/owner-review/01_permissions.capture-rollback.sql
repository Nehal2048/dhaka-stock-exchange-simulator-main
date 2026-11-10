-- OWNER-REVIEW ONLY. Capture/download the single rollback_sql result BEFORE up.
-- capture_ready must be true and rollback_sql non-NULL.
-- Grant dependencies outside the simple owner-only boundary are rejected.
-- No writes: captures current direct table/column grants for exactly the roles
-- and objects the hardening migration changes. Run as postgres.
WITH objects AS (
SELECT c.oid,c.relname,c.relowner,c.relacl FROM pg_class c
JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relname IN ('profiles','wallets','wallet_transactions')
), rights AS (
SELECT o.relname,NULL::text AS column_name,a.grantor,a.grantee,a.privilege_type,a.is_grantable
FROM objects o CROSS JOIN LATERAL aclexplode(coalesce(o.relacl,acldefault('r',o.relowner))) a
UNION ALL
SELECT o.relname,col.attname,a.grantor,a.grantee,a.privilege_type,a.is_grantable
FROM objects o JOIN pg_attribute col ON col.attrelid=o.oid AND col.attnum>0 AND NOT col.attisdropped
CROSS JOIN LATERAL aclexplode(col.attacl) a
), unsafe AS (
 SELECT EXISTS(SELECT 1 FROM rights r JOIN objects o USING(relname)
  WHERE r.grantor<>o.relowner OR (r.is_grantable AND
   (r.grantee=0 OR r.grantee IN(SELECT oid FROM pg_roles WHERE rolname IN('anon','authenticated')))))
  OR EXISTS(SELECT 1 FROM objects WHERE relowner<>(SELECT oid FROM pg_roles WHERE rolname='postgres'))
  OR (SELECT count(*) FROM objects)<>3
  OR current_user<>'postgres' OR session_user<>'postgres'
  OR current_setting('server_version_num')::int NOT BETWEEN 170000 AND 179999 AS blocked
), statements AS (
SELECT format('SET LOCAL ROLE %I; GRANT %s%s ON TABLE public.%I TO %s%s;',
pg_get_userbyid(grantor),privilege_type,
CASE WHEN column_name IS NULL THEN '' ELSE format(' (%I)',column_name) END,
relname,CASE WHEN grantee=0 THEN 'PUBLIC' ELSE quote_ident(pg_get_userbyid(grantee)) END,
CASE WHEN is_grantable THEN ' WITH GRANT OPTION' ELSE '' END) AS sql
FROM rights WHERE grantee=0 OR grantee IN (SELECT oid FROM pg_roles WHERE rolname IN ('anon','authenticated'))
)
SELECT CASE WHEN (SELECT blocked FROM unsafe) THEN NULL ELSE
'BEGIN; SET LOCAL lock_timeout = ''5s''; SET LOCAL statement_timeout = ''30s''; ' || E'\n' ||
'DO $guard$ BEGIN IF current_user<>''postgres'' OR session_user<>''postgres'' THEN RAISE EXCEPTION ''Dedicated postgres session required''; END IF; END $guard$;' || E'\n' ||
'REVOKE ALL PRIVILEGES ON TABLE public.profiles, public.wallets, public.wallet_transactions FROM PUBLIC, anon, authenticated;' || E'\n' ||
coalesce((SELECT string_agg(format('REVOKE ALL PRIVILEGES (%s) ON TABLE public.%I FROM PUBLIC, anon, authenticated;',cols,relname),E'\n') FROM (
SELECT o.relname,string_agg(quote_ident(col.attname),',' ORDER BY col.attnum) AS cols FROM objects o
JOIN pg_attribute col ON col.attrelid=o.oid AND col.attnum>0 AND NOT col.attisdropped GROUP BY o.relname
) q),'') || E'\n' || coalesce((SELECT string_agg(sql,E'\n' ORDER BY sql) FROM statements),'') || E'\nRESET ROLE; COMMIT;' END AS rollback_sql,
(SELECT NOT blocked FROM unsafe) AS capture_ready,
CASE WHEN (SELECT blocked FROM unsafe) THEN 'STOP: review owners, grantors, grant options, dependencies or PostgreSQL version' ELSE 'Owner-origin grants only; generated role switches remain postgres; save output before up' END AS readiness;
