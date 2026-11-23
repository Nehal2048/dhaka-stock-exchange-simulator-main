-- OWNER REVIEW. Roll back the application first. Do not use CASCADE.
-- Run outside a transaction because DROP INDEX CONCURRENTLY requires it.
DROP FUNCTION public.ledger_read_page(uuid,text,date,date,text,text,text,text,integer,jsonb,jsonb,text);
DROP INDEX CONCURRENTLY public.ledger_wallet_user_time_id_idx;
DROP INDEX CONCURRENTLY public.ledger_trades_user_time_id_idx;
-- No financial records, existing indexes, settlement functions or grants are changed.
