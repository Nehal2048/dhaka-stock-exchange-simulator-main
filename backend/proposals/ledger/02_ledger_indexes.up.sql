-- OWNER REVIEW. Run separately, OUTSIDE a transaction. Retain existing indexes.
CREATE INDEX CONCURRENTLY ledger_wallet_user_time_id_idx ON public.wallet_transactions(user_id,created_at DESC,id DESC);
CREATE INDEX CONCURRENTLY ledger_trades_user_time_id_idx ON public.trades(user_id,created_at DESC,id DESC);
-- Symbol index is intentionally deferred until EXPLAIN evidence justifies it.
