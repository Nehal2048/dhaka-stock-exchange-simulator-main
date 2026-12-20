-- Catalog and singleton checks only. The forward migration reruns them under its locks.
\set ON_ERROR_STOP on
\ir hosted_function_contract.sql
\ir access_contract.sql
DO $preflight$
DECLARE
 role_name text;
 guarded_relation text;
 target text;
BEGIN
 IF current_user<>'postgres' OR current_setting('server_version_num')::int NOT BETWEEN 170000 AND 179999 THEN
  RAISE EXCEPTION 'F17 requires the reviewed postgres owner and PostgreSQL 17';
 END IF;
 IF to_regnamespace('f17_private') IS NOT NULL OR EXISTS (
  SELECT FROM pg_attribute WHERE attrelid='public.profiles'::regclass
  AND attname IN ('suspended_until','comments_restricted_at') AND NOT attisdropped
 ) THEN RAISE EXCEPTION 'Unexpected existing F17 objects'; END IF;
 IF (SELECT count(*) FROM public.simulator_settings)<>1 OR NOT EXISTS (
  SELECT FROM public.simulator_settings WHERE id AND starting_capital=100000
 ) THEN RAISE EXCEPTION 'Unexpected simulator settings singleton or capital'; END IF;
 IF NOT EXISTS (SELECT FROM public.profiles WHERE role='admin' AND NOT suspended) THEN
  RAISE EXCEPTION 'No active administrator';
 END IF;
 IF (SELECT count(*) FROM pg_trigger WHERE tgrelid='auth.users'::regclass AND NOT tgisinternal)<>2
  OR NOT EXISTS (SELECT FROM pg_trigger WHERE tgrelid='auth.users'::regclass AND tgenabled='O' AND tgtype=5
    AND tgname='on_auth_user_created' AND tgfoid='public.handle_new_user()'::regprocedure)
  OR NOT EXISTS (SELECT FROM pg_trigger WHERE tgrelid='auth.users'::regclass AND tgenabled='O' AND tgtype=5
    AND tgname='on_auth_user_created_wallet' AND tgfoid='public.create_wallet_for_new_user()'::regprocedure) THEN
  RAISE EXCEPTION 'Unexpected Auth signup trigger contract';
 END IF;
 IF NOT EXISTS (
  SELECT FROM pg_index i JOIN pg_class c ON c.oid=i.indexrelid
  WHERE i.indrelid='public.wallet_transactions'::regclass AND c.relname='wallet_transactions_initial_capital_once'
   AND i.indisunique AND i.indisvalid AND i.indnkeyatts=1
   AND pg_get_indexdef(i.indexrelid,1,true)='user_id'
   AND pg_get_expr(i.indpred,i.indrelid)='(type = ''initial_capital''::text)'
 ) THEN RAISE EXCEPTION 'Missing one-credit-per-user index'; END IF;
 FOREACH target IN ARRAY ARRAY['profiles','simulator_settings','comments','wallets','wallet_transactions','trades'] LOOP
  IF NOT EXISTS (SELECT FROM pg_class WHERE oid=('public.'||target)::regclass
     AND relrowsecurity AND relowner='postgres'::regrole) THEN
   RAISE EXCEPTION 'Unexpected owner/RLS on %',target;
  END IF;
 END LOOP;
 IF EXISTS (SELECT FROM pg_roles WHERE rolname IN ('anon','authenticated') AND rolbypassrls)
  OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname='service_role' AND rolbypassrls) THEN
  RAISE EXCEPTION 'Unexpected client or backend RLS bypass attributes';
 END IF;
 IF EXISTS (SELECT FROM pg_trigger WHERE NOT tgisinternal AND tgrelid IN (
  'public.profiles'::regclass,'public.simulator_settings'::regclass,'public.comments'::regclass,
  'public.wallets'::regclass,'public.wallet_transactions'::regclass,'public.trades'::regclass)) THEN
  RAISE EXCEPTION 'Unreviewed trigger on a protected relation';
 END IF;
 IF NOT EXISTS (SELECT FROM pg_policy WHERE polrelid='public.profiles'::regclass
   AND polname='users can read their own profile' AND polcmd='r'
   AND polroles=ARRAY['authenticated'::regrole::oid] AND polpermissive)
  OR (SELECT count(*) FROM pg_policy WHERE polrelid='public.profiles'::regclass)<>1
  OR EXISTS (SELECT FROM pg_policy WHERE polrelid IN ('public.wallets'::regclass,
    'public.wallet_transactions'::regclass,'public.simulator_settings'::regclass,'public.comments'::regclass)) THEN
  RAISE EXCEPTION 'Unexpected profile, wallet, settings or comment policies';
 END IF;
 FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
  IF role_name IN ('anon','authenticated') THEN
   FOREACH guarded_relation IN ARRAY ARRAY['public.wallets','public.wallet_transactions'] LOOP
    IF has_any_column_privilege(role_name,guarded_relation,'SELECT,INSERT,UPDATE')
     OR has_table_privilege(role_name,guarded_relation,'DELETE') THEN
     RAISE EXCEPTION 'Unexpected preflight client wallet privilege for % on %',role_name,guarded_relation;
    END IF;
   END LOOP;
   IF has_any_column_privilege(role_name,'public.profiles','INSERT,UPDATE')
    OR has_table_privilege(role_name,'public.profiles','DELETE') THEN
    RAISE EXCEPTION 'Unexpected preflight client profile write for %',role_name;
   END IF;
  END IF;
  IF pg_has_role(role_name,'postgres','MEMBER') OR EXISTS (
   SELECT FROM pg_roles WHERE rolname=role_name AND (rolsuper OR rolcreaterole OR rolcreatedb)
  ) THEN RAISE EXCEPTION 'Unexpected elevated membership/attributes for %',role_name; END IF;
 END LOOP;
END
$preflight$;
