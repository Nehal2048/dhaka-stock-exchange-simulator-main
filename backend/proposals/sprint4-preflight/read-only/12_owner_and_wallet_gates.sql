-- Supplemental checks from the hosted exports. No lock or DDL test is attempted.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '20s';
SET LOCAL lock_timeout = '2s';
SET LOCAL search_path = pg_catalog;

WITH exposed AS (
 SELECT r.rolname, format('%I.%I',n.nspname,c.relname) AS relation_name,
  has_table_privilege(r.oid,c.oid,'TRUNCATE') AS can_truncate,
  has_table_privilege(r.oid,c.oid,'TRIGGER') AS can_create_trigger
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 CROSS JOIN pg_roles r
 WHERE r.rolname IN ('anon','authenticated') AND n.nspname='public'
   AND c.relname IN ('holdings','portfolio_imports','imported_holdings','companies','daily_quotes',
     'market_sync_settings','market_syncs')
), wallets AS (
 SELECT count(*) FILTER (
  WHERE ledger_balance::text IN ('NaN','Infinity','-Infinity')
     OR available_balance::text IN ('NaN','Infinity','-Infinity')
     OR reserved_balance::text IN ('NaN','Infinity','-Infinity')
     OR ledger_balance<0 OR available_balance<0 OR reserved_balance<0
     OR reserved_balance<>trunc(reserved_balance,2)
     OR ledger_balance<>available_balance+reserved_balance
 ) AS incompatible_wallet_count
 FROM public.wallets
)
SELECT current_user AS inspection_role,
 has_table_privilege(current_user,'auth.users','MAINTAIN,UPDATE,DELETE,TRUNCATE') AS auth_lock_acl_present,
 (SELECT pg_has_role(current_user,relowner,'USAGE') FROM pg_class
   WHERE oid=to_regclass('storage.objects')) AS inherits_storage_owner,
 (SELECT pg_has_role(current_user,relowner,'SET') FROM pg_class
   WHERE oid=to_regclass('storage.objects')) AS can_set_storage_owner,
 NULLIF(current_setting('supautils.policy_grants',true),'') IS NOT NULL AS managed_policy_configuration_visible,
 (SELECT jsonb_agg(to_jsonb(e) ORDER BY relation_name,rolname) FROM exposed e) AS other_financial_input_grants,
 wallets.incompatible_wallet_count
FROM wallets;

ROLLBACK;
