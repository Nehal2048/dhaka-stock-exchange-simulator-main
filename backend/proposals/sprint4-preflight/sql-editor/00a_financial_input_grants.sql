-- Separate approval required. The rollback assumes this directly granted owner ACL.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '20s';
SET LOCAL search_path = pg_catalog;
DO $baseline$
DECLARE target text; caller text; privilege text;
BEGIN
 FOREACH target IN ARRAY ARRAY['public.companies', 'public.daily_quotes', 'public.holdings', 'public.imported_holdings', 'public.market_sync_settings', 'public.market_syncs', 'public.portfolio_imports'] LOOP
  FOREACH caller IN ARRAY ARRAY['anon','authenticated'] LOOP
   FOREACH privilege IN ARRAY ARRAY['TRUNCATE','TRIGGER'] LOOP
    IF NOT EXISTS (
     SELECT FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) a
     WHERE c.oid=to_regclass(target) AND c.relowner=current_user::regrole
      AND a.grantor=c.relowner AND a.grantee=caller::regrole
      AND a.privilege_type=privilege AND NOT a.is_grantable
    ) THEN
     RAISE EXCEPTION 'Unexpected baseline grant: % % on %',caller,privilege,target;
    END IF;
   END LOOP;
  END LOOP;
 END LOOP;
END
$baseline$;
REVOKE TRUNCATE, TRIGGER ON TABLE public.companies, public.daily_quotes, public.holdings, public.imported_holdings, public.market_sync_settings, public.market_syncs, public.portfolio_imports
 FROM anon, authenticated RESTRICT;
DO $verify$
DECLARE target text; caller text;
BEGIN
 FOREACH target IN ARRAY ARRAY['public.companies', 'public.daily_quotes', 'public.holdings', 'public.imported_holdings', 'public.market_sync_settings', 'public.market_syncs', 'public.portfolio_imports'] LOOP
  FOREACH caller IN ARRAY ARRAY['anon','authenticated'] LOOP
   IF has_table_privilege(caller,target,'TRUNCATE,TRIGGER') THEN
    RAISE EXCEPTION 'Residual client privilege: % on %',caller,target;
   END IF;
  END LOOP;
  IF NOT has_table_privilege('service_role',target,'SELECT')
   OR NOT has_table_privilege('service_role',target,'INSERT')
   OR NOT has_table_privilege('service_role',target,'UPDATE')
   OR NOT has_table_privilege('service_role',target,'DELETE') THEN
    RAISE EXCEPTION 'Required service-role CRUD missing on %',target;
  END IF;
 END LOOP;
END
$verify$;
COMMIT;
