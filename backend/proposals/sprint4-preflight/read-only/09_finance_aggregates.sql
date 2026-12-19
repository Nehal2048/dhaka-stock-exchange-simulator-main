BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '20s';
SET LOCAL lock_timeout = '2s';
SET LOCAL search_path = pg_catalog;

-- Optional, after validating columns and types. No account or holding details are returned.
SELECT
 (SELECT max(session_date) FROM public.daily_quotes) AS latest_daily_quote_date,
 (SELECT count(*) FROM public.holdings h WHERE NOT EXISTS (
   SELECT FROM (SELECT q.ltp FROM public.daily_quotes q WHERE q.symbol=h.symbol ORDER BY q.session_date DESC LIMIT 1) latest WHERE latest.ltp IS NOT NULL)) AS holdings_without_latest_price,
 (SELECT jsonb_object_agg(type,n) FROM (SELECT type,count(*) AS n FROM public.wallet_transactions GROUP BY type) w) AS ledger_type_counts,
 (SELECT count(*) FROM public.wallet_transactions
   WHERE (type='deposit' AND amount<=0) OR (type='withdrawal' AND amount>=0)) AS external_flow_sign_exceptions,
 (SELECT count(DISTINCT user_id) FROM public.wallet_transactions
   WHERE idempotency_key ~ '^portfolio-import-[0-9]+-cash$') AS import_cash_marker_accounts,
 (SELECT count(DISTINCT user_id) FROM public.portfolio_imports WHERE status='confirmed') AS confirmed_import_accounts,
 (SELECT count(*) FROM public.portfolio_imports
   WHERE (status='confirmed') IS DISTINCT FROM (confirmed_at IS NOT NULL)) AS confirmation_metadata_disagreements;

ROLLBACK;
