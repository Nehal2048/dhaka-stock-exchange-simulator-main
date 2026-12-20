BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '20s';
SET LOCAL lock_timeout = '2s';
SET LOCAL search_path = pg_catalog;

WITH expected(signature,body_md5) AS (VALUES
 ('public.create_wallet_for_new_user()','13942f7f385c7406bfe43ddacc952b2f'),
 ('public.execute_trade(uuid,text,text,bigint,numeric,text)','a05aa22ad5f273b989ff482fc8945e04'),
 ('public.handle_new_user()','1ee5b1db26631efc4faa028d346dc8e5'),
 ('public.ledger_read_page(uuid,text,date,date,text,text,text,text,integer,jsonb,jsonb,text)','a4a5b305b8504f0b587071b29420ebc5'),
 ('public.wallet_apply(uuid,numeric,text,text)','0c670afc0632d8d2a2d4d5c53b4adfa5'),
 ('public.wallet_apply(uuid,numeric,text,text,text)','195b8c9c90dcbf1b94b0268cd996f249')
), targets AS (
 SELECT p.oid FROM pg_proc p JOIN pg_namespace s ON s.oid=p.pronamespace
 WHERE p.prokind IN ('f','p') AND (s.nspname='f17_private'
   OR (s.nspname IN ('public','private') AND p.proname ~ '(^f1[67]_|wallet|trade|signup|new_user|ledger_read_page|portfolio_import|moderation)'))
 UNION
 SELECT g.tgfoid FROM pg_trigger g JOIN pg_class c ON c.oid=g.tgrelid
 JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE NOT g.tgisinternal AND ((n.nspname = 'public' AND c.relname IN (
 'profiles','wallets','wallet_transactions','simulator_settings','trades','holdings',
 'portfolio_imports','imported_holdings','comments','companies','daily_quotes',
 'company_latest_quotes','market_syncs','market_sync_settings'))
 OR n.nspname = 'f17_private'
 OR (n.nspname = 'auth' AND c.relname = 'users')
 OR (n.nspname = 'storage' AND c.relname IN ('objects','buckets')))
), routines AS (
 SELECT p.*, md5(btrim(replace(p.prosrc,chr(13),''),E' \n\t')) AS live_md5,
 pg_get_functiondef(p.oid) AS definition
 FROM targets t JOIN pg_proc p ON p.oid=t.oid
)
SELECT coalesce(e.signature,p.oid::regprocedure::text) AS signature,
 p.oid IS NOT NULL AS present, e.body_md5 AS baseline_md5,p.live_md5,
 CASE WHEN e.signature IS NOT NULL THEN e.body_md5=p.live_md5 END AS body_matches,
 p.proowner::regrole AS owner,p.prosecdef,p.provolatile,p.proparallel,p.proisstrict,p.proleakproof,
 l.lanname,p.proretset,p.prokind,p.proargnames,pg_get_function_result(p.oid) AS result,
 pg_get_expr(p.proargdefaults,0) AS argument_defaults,
 ARRAY(SELECT s FROM unnest(p.proconfig) s WHERE split_part(s,'=',1) IN ('search_path','TimeZone','timezone')) AS runtime_settings,
 p.proacl, has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute,
 has_function_privilege('service_role',p.oid,'EXECUTE') AS service_execute,
 CASE WHEN p.definition ~* '(vault|secret|password|bearer|api[_-]?key|https?://|jwt|connection_string)' THEN NULL
      ELSE p.definition END AS filtered_definition
FROM expected e FULL JOIN routines p ON p.oid=to_regprocedure(e.signature)
LEFT JOIN pg_language l ON l.oid=p.prolang
ORDER BY 1;

ROLLBACK;
