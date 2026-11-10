-- READ ONLY. Owner preflight; save results and rollback output before approving up.
SELECT current_user,current_database(),version();
SELECT c.oid::regclass AS table_name,pg_get_userbyid(c.relowner) AS owner,c.relrowsecurity,c.relforcerowsecurity,c.relacl
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE (n.nspname='public' AND c.relname IN ('profiles','wallets','wallet_transactions'))
OR (n.nspname='storage' AND c.relname IN ('objects','buckets'));
SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check FROM pg_policies
WHERE (schemaname='public' AND tablename IN ('profiles','wallets','wallet_transactions')) OR schemaname='storage';
SELECT table_name,column_name,data_type,is_nullable,column_default,numeric_precision,numeric_scale
FROM information_schema.columns WHERE table_schema='public' AND table_name IN ('profiles','wallets','wallet_transactions') ORDER BY table_name,ordinal_position;
SELECT p.oid::regprocedure AS signature,pg_get_userbyid(p.proowner) AS owner,p.proacl,pg_get_functiondef(p.oid) AS definition
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('wallet_apply','create_wallet_for_new_user');
SELECT indexname,indexdef FROM pg_indexes WHERE schemaname='public' AND tablename IN ('wallets','wallet_transactions');
SELECT count(*) AS duplicate_initial_user_groups FROM (SELECT user_id FROM public.wallet_transactions WHERE type='initial_capital' GROUP BY user_id HAVING count(*)>1) q;
SELECT count(*) AS legacy_null_key_rows FROM public.wallet_transactions WHERE idempotency_key IS NULL;
SELECT id,public,file_size_limit,allowed_mime_types FROM storage.buckets WHERE id='profile-avatars';
-- Additionally run 01_permissions.verify.sql and the existing effective-access
-- SELECT checks. No named role membership or PUBLIC grants are assumed safe.
