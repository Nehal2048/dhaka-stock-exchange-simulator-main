-- READ ONLY: PostgreSQL 17 verification. Run before AND after; expected is POST-up.
SELECT current_user,session_user,current_setting('server_version') AS version;
SELECT r.role_name,c.oid::regclass AS table_name,p.privilege,
 has_table_privilege(r.role_name,c.oid,p.privilege) AS actual,
 (r.role_name='authenticated' AND c.oid='public.profiles'::regclass AND p.privilege='SELECT') AS expected_after
FROM (VALUES('anon'),('authenticated')) r(role_name) CROSS JOIN pg_class c
CROSS JOIN (VALUES('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER'),('MAINTAIN')) p(privilege)
WHERE c.oid IN('public.profiles'::regclass,'public.wallets'::regclass,'public.wallet_transactions'::regclass);
SELECT r.role_name,c.oid::regclass AS table_name,a.attname,p.privilege,
 has_column_privilege(r.role_name,c.oid,a.attnum,p.privilege) AS actual,
 (r.role_name='authenticated' AND c.oid='public.profiles'::regclass AND p.privilege='SELECT') AS expected_after
FROM (VALUES('anon'),('authenticated')) r(role_name) CROSS JOIN pg_class c
JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped
CROSS JOIN (VALUES('SELECT'),('INSERT'),('UPDATE'),('REFERENCES')) p(privilege)
WHERE c.oid IN('public.profiles'::regclass,'public.wallets'::regclass,'public.wallet_transactions'::regclass);
SELECT c.oid::regclass AS table_name,p.privilege,has_table_privilege('service_role',c.oid,p.privilege) AS allowed
FROM pg_class c CROSS JOIN(VALUES('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER'),('MAINTAIN')) p(privilege)
WHERE c.oid IN('public.profiles'::regclass,'public.wallets'::regclass,'public.wallet_transactions'::regclass);
SELECT p.oid::regprocedure AS function_name,pg_get_userbyid(p.proowner) AS owner,p.prosecdef,p.proacl,p.proconfig,
 c.oid::regclass AS target,t.privilege,has_table_privilege(p.proowner,c.oid,t.privilege) AS owner_allowed
FROM pg_proc p CROSS JOIN pg_class c CROSS JOIN(VALUES('SELECT'),('INSERT'),('UPDATE')) t(privilege)
WHERE p.oid IN('public.handle_new_user()'::regprocedure,'public.create_wallet_for_new_user()'::regprocedure,'public.wallet_apply(uuid,numeric,text,text)'::regprocedure)
AND c.oid IN('public.profiles'::regclass,'public.wallets'::regclass,'public.wallet_transactions'::regclass);
SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check FROM pg_policies WHERE schemaname='public' AND tablename IN('profiles','wallets','wallet_transactions');
