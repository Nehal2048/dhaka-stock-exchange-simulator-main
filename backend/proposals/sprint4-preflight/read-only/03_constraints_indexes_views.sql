BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '20s';
SET LOCAL lock_timeout = '2s';
SET LOCAL search_path = pg_catalog;

WITH targets AS (
 SELECT c.oid,n.nspname,c.relname,c.relkind FROM pg_class c
 JOIN pg_namespace n ON n.oid=c.relnamespace WHERE ((n.nspname = 'public' AND c.relname IN (
 'profiles','wallets','wallet_transactions','simulator_settings','trades','holdings',
 'portfolio_imports','imported_holdings','comments','companies','daily_quotes',
 'company_latest_quotes','market_syncs','market_sync_settings'))
 OR n.nspname = 'f17_private'
 OR (n.nspname = 'auth' AND c.relname = 'users')
 OR (n.nspname = 'storage' AND c.relname IN ('objects','buckets')))
)
SELECT t.nspname,t.relname,'constraint' AS kind,k.conname AS object_name,k.convalidated AS valid,
 pg_get_constraintdef(k.oid) AS definition
FROM targets t JOIN pg_constraint k ON k.conrelid=t.oid
UNION ALL
SELECT t.nspname,t.relname,'index',i.indexrelid::regclass::text,i.indisvalid,pg_get_indexdef(i.indexrelid)
FROM targets t JOIN pg_index i ON i.indrelid=t.oid
UNION ALL
SELECT nspname,relname,'view',relname,true,pg_get_viewdef(oid) FROM targets WHERE relkind IN ('v','m')
ORDER BY 1,2,3,4;

ROLLBACK;
