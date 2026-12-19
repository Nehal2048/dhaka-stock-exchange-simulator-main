BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '20s';
SET LOCAL lock_timeout = '2s';
SET LOCAL search_path = pg_catalog;

WITH targets AS (
 SELECT c.oid,n.nspname,c.relname FROM pg_class c
 JOIN pg_namespace n ON n.oid=c.relnamespace WHERE ((n.nspname = 'public' AND c.relname IN (
 'profiles','wallets','wallet_transactions','simulator_settings','trades','holdings',
 'portfolio_imports','imported_holdings','comments','companies','daily_quotes',
 'company_latest_quotes','market_syncs','market_sync_settings'))
 OR n.nspname = 'f17_private'
 OR (n.nspname = 'auth' AND c.relname = 'users')
 OR (n.nspname = 'storage' AND c.relname IN ('objects','buckets')))
)
SELECT t.nspname,t.relname,'trigger' AS kind,g.tgname AS name,
 jsonb_build_object('enabled',g.tgenabled,'routine',g.tgfoid::regprocedure::text,
  'definition',pg_get_triggerdef(g.oid)) AS details
FROM targets t JOIN pg_trigger g ON g.tgrelid=t.oid WHERE NOT g.tgisinternal
UNION ALL
SELECT t.nspname,t.relname,'policy',p.policyname,
 jsonb_build_object('mode',p.permissive,'roles',p.roles,'command',p.cmd,'using',p.qual,'check',p.with_check)
FROM targets t JOIN pg_policies p ON p.schemaname=t.nspname AND p.tablename=t.relname
ORDER BY 1,2,3,4;

ROLLBACK;
