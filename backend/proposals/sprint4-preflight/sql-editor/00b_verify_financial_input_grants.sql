BEGIN READ ONLY;
SET LOCAL statement_timeout = '20s';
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
ROLLBACK;
