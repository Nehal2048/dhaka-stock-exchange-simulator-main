-- Read-only post-deployment verification. Run as the database owner.
SELECT p.oid::regprocedure,p.prosecdef,p.provolatile,p.proconfig,
 has_function_privilege('anon',p.oid,'EXECUTE') anon_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') authenticated_execute,
 has_function_privilege('service_role',p.oid,'EXECUTE') service_execute
FROM pg_proc p WHERE p.oid=to_regprocedure('public.ledger_read_page(uuid,text,date,date,text,text,text,text,integer,jsonb,jsonb,text)');
SELECT c.relname,i.indisvalid,i.indisready,pg_get_indexdef(i.indexrelid)
FROM pg_index i JOIN pg_class c ON c.oid=i.indexrelid
WHERE c.relname IN ('ledger_wallet_user_time_id_idx','ledger_trades_user_time_id_idx');
SELECT c.oid::regclass,c.relrowsecurity,c.relforcerowsecurity,
 has_schema_privilege('service_role','public','USAGE') service_schema_usage,
 has_table_privilege('service_role',c.oid,'SELECT') service_select
FROM pg_class c WHERE c.oid IN ('public.trades'::regclass,'public.wallet_transactions'::regclass);
SELECT rolname,rolbypassrls FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role');
SELECT coalesce(bool_or(a.grantee=0 AND a.privilege_type='EXECUTE'),false) AS public_execute
FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
WHERE p.oid=to_regprocedure('public.ledger_read_page(uuid,text,date,date,text,text,text,text,integer,jsonb,jsonb,text)');
SELECT schemaname,tablename,policyname,roles,cmd,qual,with_check FROM pg_policies
WHERE schemaname='public' AND tablename IN ('trades','wallet_transactions');
-- Verify a particular approved owner through the authenticated app. Never SELECT an arbitrary
-- owner from the database to impersonate them. See README.md for manual acceptance.
