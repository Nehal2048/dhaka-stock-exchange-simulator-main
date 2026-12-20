BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '20s';
SET LOCAL lock_timeout = '2s';
SET LOCAL search_path = pg_catalog;

WITH expected(schema_name, relation_name) AS (VALUES
 ('auth','users'),('storage','objects'),('storage','buckets'),('public','profiles'),
 ('public','wallets'),('public','wallet_transactions'),('public','simulator_settings'),('public','trades'),
 ('public','holdings'),('public','portfolio_imports'),('public','imported_holdings'),('public','comments'),
 ('public','companies'),('public','daily_quotes'),('public','company_latest_quotes'),('public','market_syncs'),
 ('public','market_sync_settings')
 UNION ALL SELECT n.nspname,c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='f17_private' AND c.relkind IN ('r','p','v','m','S'))
SELECT e.*, c.oid IS NOT NULL AS present, c.relkind, c.relowner::regrole AS owner,
 c.relrowsecurity AS rls, c.relforcerowsecurity AS force_rls, c.reloptions, c.relacl,
 a.attnum, a.attname, format_type(a.atttypid,a.atttypmod) AS type,
 a.attnotnull, a.attidentity, a.attgenerated, pg_get_expr(d.adbin,d.adrelid) AS column_default,
 a.attacl AS column_acl
FROM expected e LEFT JOIN pg_namespace n ON n.nspname=e.schema_name
LEFT JOIN pg_class c ON c.relnamespace=n.oid AND c.relname=e.relation_name
LEFT JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped
LEFT JOIN pg_attrdef d ON d.adrelid=c.oid AND d.adnum=a.attnum
ORDER BY 1,2,a.attnum;

ROLLBACK;
