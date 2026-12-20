BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '20s';
SET LOCAL lock_timeout = '2s';
SET LOCAL search_path = pg_catalog;

WITH roles AS (
 SELECT oid,rolname FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role','postgres','authenticator','supabase_auth_admin','supabase_storage_admin')
), targets AS (
 SELECT c.oid,n.nspname,c.relname,c.relkind,c.relacl FROM pg_class c
 JOIN pg_namespace n ON n.oid=c.relnamespace WHERE ((n.nspname = 'public' AND c.relname IN (
 'profiles','wallets','wallet_transactions','simulator_settings','trades','holdings',
 'portfolio_imports','imported_holdings','comments','companies','daily_quotes',
 'company_latest_quotes','market_syncs','market_sync_settings'))
 OR n.nspname = 'f17_private'
 OR (n.nspname = 'auth' AND c.relname = 'users')
 OR (n.nspname = 'storage' AND c.relname IN ('objects','buckets')))
), sequences AS (
 SELECT oid, nspname, relname, relacl FROM targets WHERE relkind='S'
 UNION
 SELECT s.oid,n.nspname,s.relname,s.relacl FROM pg_depend d
 JOIN pg_class s ON s.oid=d.objid AND s.relkind='S'
 JOIN pg_namespace n ON n.oid=s.relnamespace
 WHERE d.classid='pg_class'::regclass AND d.refclassid='pg_class'::regclass
 AND d.deptype IN ('i','a') AND d.refobjid IN (SELECT oid FROM targets)
)
SELECT 'relation' AS kind,format('%I.%I',nspname,relname) AS object_name,r.rolname,
 jsonb_build_object('select',has_table_privilege(r.oid,t.oid,'SELECT'),'insert',has_table_privilege(r.oid,t.oid,'INSERT'),
 'update',has_table_privilege(r.oid,t.oid,'UPDATE'),'delete',has_table_privilege(r.oid,t.oid,'DELETE'),
 'truncate',has_table_privilege(r.oid,t.oid,'TRUNCATE'),'trigger',has_table_privilege(r.oid,t.oid,'TRIGGER')) AS effective
FROM targets t CROSS JOIN roles r WHERE t.relkind<>'S'
UNION ALL
SELECT 'column',format('%I.%I.%I',nspname,relname,a.attname),r.rolname,
 jsonb_build_object('select',has_column_privilege(r.oid,t.oid,a.attnum,'SELECT'),
 'insert',has_column_privilege(r.oid,t.oid,a.attnum,'INSERT'),'update',has_column_privilege(r.oid,t.oid,a.attnum,'UPDATE'))
FROM targets t JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum>0 AND NOT a.attisdropped
CROSS JOIN roles r WHERE t.relkind<>'S' AND (a.attacl IS NOT NULL OR t.relname IN ('profiles','simulator_settings','portfolio_imports','wallets','wallet_transactions','trades'))
UNION ALL
SELECT 'sequence',format('%I.%I',nspname,relname),r.rolname,jsonb_build_object('acl',relacl,
 'usage',has_sequence_privilege(r.oid,s.oid,'USAGE'),'select',has_sequence_privilege(r.oid,s.oid,'SELECT'),
 'update',has_sequence_privilege(r.oid,s.oid,'UPDATE'))
FROM sequences s CROSS JOIN roles r
UNION ALL
SELECT 'schema',n.nspname,r.rolname,jsonb_build_object('acl',n.nspacl,
 'usage',has_schema_privilege(r.oid,n.oid,'USAGE'),'create',has_schema_privilege(r.oid,n.oid,'CREATE'))
FROM pg_namespace n CROSS JOIN roles r WHERE n.nspname IN ('public','auth','storage','f17_private')
ORDER BY 1,2,3;

ROLLBACK;
