-- Post-deployment metadata checks only. Does not call the RPC.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '20s';
SET LOCAL lock_timeout = '2s';
DO $verify$
DECLARE
 target regprocedure := to_regprocedure('public.f16_leaderboard_candidates(uuid,timestamptz,integer)');
 required record;
BEGIN
 IF NOT EXISTS (SELECT FROM pg_proc p WHERE p.oid=target AND NOT p.prosecdef
     AND p.provolatile='s' AND p.proretset AND p.proowner='postgres'::regrole
     AND 'search_path=""'=ANY(p.proconfig))
 OR has_function_privilege('anon',target,'EXECUTE')
 OR has_function_privilege('authenticated',target,'EXECUTE')
 OR NOT has_function_privilege('service_role',target,'EXECUTE') THEN
   RAISE EXCEPTION 'Unexpected F16 candidate metadata or grants';
 END IF;
 FOR required IN SELECT * FROM (VALUES
  ('profiles','id'),('profiles','name'),('profiles','role'),('profiles','suspended'),('profiles','suspended_until'),
  ('trades','user_id'),('portfolio_imports','user_id'),('portfolio_imports','status'),
  ('wallet_transactions','user_id'),('wallet_transactions','idempotency_key')
 ) AS r(relation_name,column_name) LOOP
  IF NOT has_column_privilege('service_role','public.'||required.relation_name,required.column_name,'SELECT') THEN
   RAISE EXCEPTION 'F16 service read missing for %.%',required.relation_name,required.column_name;
  END IF;
 END LOOP;
END
$verify$;
ROLLBACK;
