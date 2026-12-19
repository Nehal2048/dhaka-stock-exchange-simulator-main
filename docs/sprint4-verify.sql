-- Run manually in the Supabase SQL Editor with an authorized schema-review role.
-- Results contain schema metadata and a single non-personal setting. Review locally
-- before sharing definitions or policy expressions outside the project.
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '20s';

-- Inventory includes missing expected relations, RLS status, and effective grants.
WITH expected(schema_name, relation_name) AS (
  VALUES ('auth','users'), ('public','profiles'), ('public','simulator_settings'),
    ('public','wallets'), ('public','wallet_transactions'), ('public','trades'),
    ('public','orders'), ('public','holdings'), ('public','portfolios'),
    ('public','portfolio_imports'), ('public','imported_holdings'),
    ('public','companies'), ('public','daily_quotes'), ('public','company_latest_quotes'),
    ('public','market_syncs'),
    ('public','comments')
)
SELECT e.*, c.oid IS NOT NULL AS present, c.relkind, c.relrowsecurity AS rls,
       c.relforcerowsecurity AS force_rls, c.relacl AS stored_acl,
       has_table_privilege('anon', c.oid, 'SELECT') AS anon_read,
       has_table_privilege('authenticated', c.oid, 'SELECT') AS authenticated_read,
       has_table_privilege('authenticated', c.oid, 'UPDATE') AS authenticated_update,
       has_table_privilege('authenticated', c.oid, 'INSERT') AS authenticated_insert,
       has_table_privilege('authenticated', c.oid, 'DELETE') AS authenticated_delete
FROM expected e LEFT JOIN pg_namespace n ON n.nspname = e.schema_name
LEFT JOIN pg_class c ON c.relnamespace = n.oid AND c.relname = e.relation_name
ORDER BY 1, 2;

SELECT c.relname, a.attname, format_type(a.atttypid,a.atttypmod) AS data_type,
       a.attnotnull, pg_get_expr(d.adbin,d.adrelid) AS default_expression,
       a.attacl AS stored_column_acl,
       has_column_privilege('anon', c.oid, a.attnum, 'SELECT') AS anon_read,
       has_column_privilege('anon', c.oid, a.attnum, 'UPDATE') AS anon_update,
       has_column_privilege('authenticated', c.oid, a.attnum, 'SELECT') AS authenticated_read,
       has_column_privilege('authenticated', c.oid, a.attnum, 'INSERT') AS authenticated_insert,
       has_column_privilege('authenticated', c.oid, a.attnum, 'UPDATE') AS authenticated_update,
       has_column_privilege('service_role', c.oid, a.attnum, 'UPDATE') AS service_update
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
LEFT JOIN pg_attrdef d ON d.adrelid = c.oid AND d.adnum = a.attnum
WHERE n.nspname = 'public' AND (
  c.relname IN ('profiles','simulator_settings','wallets','wallet_transactions','trades',
    'orders','holdings','portfolios','portfolio_imports','imported_holdings','companies',
    'daily_quotes','company_latest_quotes','market_syncs','comments')
  OR c.relname ~ 'moderat|suspens|restrict|(^|_)ban(s|_|$)|timeout'
) ORDER BY c.relname, a.attnum;

SELECT c.relname, k.conname, k.contype, k.convalidated, pg_get_constraintdef(k.oid) AS definition
FROM pg_constraint k JOIN pg_class c ON c.oid = k.conrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relname ~
  '^(profiles|simulator_settings|wallets|wallet_transactions|trades|orders|holdings|portfolios|portfolio_imports|imported_holdings|daily_quotes|market_syncs|comments)$|moderat|suspens|restrict|timeout|(^|_)ban(s|_|$)'
ORDER BY 1, 2;

SELECT tablename, indexname, indexdef FROM pg_indexes
WHERE schemaname = 'public' AND tablename IN
  ('profiles','simulator_settings','wallets','wallet_transactions','trades','holdings',
   'portfolio_imports','imported_holdings','daily_quotes','market_syncs','comments')
ORDER BY 1, 2;

SELECT schemaname, viewname, definition FROM pg_views
WHERE schemaname = 'public' AND viewname IN ('company_latest_quotes','portfolios','holdings');

SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE (schemaname = 'public' AND tablename ~
  '^(profiles|simulator_settings|wallets|wallet_transactions|trades|orders|holdings|portfolios|portfolio_imports|imported_holdings|companies|daily_quotes|market_syncs|comments)$|moderat|suspens|restrict|timeout|(^|_)ban(s|_|$)')
  OR (schemaname = 'storage' AND tablename = 'objects')
ORDER BY 1, 2, 3;

SELECT n.nspname, c.relname, t.tgname, t.tgenabled, pg_get_triggerdef(t.oid) AS definition
FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE NOT t.tgisinternal AND ((n.nspname = 'auth' AND c.relname = 'users')
  OR (n.nspname = 'public' AND c.relname IN
    ('profiles','wallets','wallet_transactions','simulator_settings','portfolio_imports',
     'imported_holdings','holdings','trades','comments','market_syncs')))
ORDER BY 1, 2, 3;

-- Inspect code statically. No business routine is invoked.
WITH routines AS (
  SELECT p.*, n.nspname, pg_get_functiondef(p.oid) AS definition
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE p.prokind IN ('f','p') AND n.nspname IN ('public','auth','private')
    AND (p.proname ~ 'wallet|new_user|portfolio|import|holding|trade|ledger_read_page|comment|moderation|simulator_settings'
      OR EXISTS (
        SELECT FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
        JOIN pg_namespace s ON s.oid = c.relnamespace
        WHERE NOT t.tgisinternal AND t.tgfoid = p.oid
          AND ((s.nspname = 'auth' AND c.relname = 'users')
            OR (s.nspname = 'public' AND c.relname IN ('profiles','wallets','simulator_settings','comments')))
      ))
)
SELECT nspname, proname, pg_get_function_identity_arguments(oid) AS arguments,
       prosecdef AS security_definer, pg_get_userbyid(proowner) AS owner,
       proconfig, proacl,
       has_function_privilege('anon', oid, 'EXECUTE') AS anon_execute,
       has_function_privilege('authenticated', oid, 'EXECUTE') AS authenticated_execute,
       has_function_privilege('service_role', oid, 'EXECUTE') AS service_execute,
       CASE WHEN definition ~* '(vault|secret|password|bearer|api[_-]?key|https?://|jwt|connection_string)'
            THEN '[definition withheld by credential-pattern filter]'
            ELSE definition END AS definition
FROM routines ORDER BY 1, 2, 3;

-- Dynamic only so a missing table or column does not abort the inventory.
-- Returns at most ten configuration values and a row count via NOTICE.
DO $verify$
DECLARE
  setting_count bigint;
  setting_values jsonb;
BEGIN
  IF EXISTS (
    SELECT FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid
    WHERE c.oid = to_regclass('public.simulator_settings') AND c.relkind IN ('r','p')
      AND a.attname = 'starting_capital' AND a.attnum > 0 AND NOT a.attisdropped
      AND a.atttypid IN ('numeric'::regtype, 'integer'::regtype, 'bigint'::regtype)
  ) THEN
    EXECUTE 'SELECT count(*) FROM public.simulator_settings' INTO setting_count;
    EXECUTE 'SELECT jsonb_agg(starting_capital) FROM
      (SELECT starting_capital FROM public.simulator_settings ORDER BY starting_capital LIMIT 10) s'
      INTO setting_values;
    RAISE NOTICE 'simulator_settings row count: %, starting_capital values (up to ten): %',
      setting_count, setting_values;
  ELSE
    RAISE NOTICE 'simulator_settings.starting_capital missing or not a supported numeric table column';
  END IF;
END;
$verify$;

ROLLBACK;
