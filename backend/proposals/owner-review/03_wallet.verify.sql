-- SELECT ONLY: before owner approval and after disposable tests.
SELECT p.oid::regprocedure AS signature,pg_get_userbyid(p.proowner) AS owner,p.prosecdef,p.proconfig,p.proacl
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname IN ('wallet_apply','create_wallet_for_new_user');
SELECT indexname,indexdef FROM pg_indexes WHERE schemaname='public'
AND tablename IN ('wallets','wallet_transactions');
SELECT user_id,count(*) FROM public.wallet_transactions WHERE type='initial_capital'
GROUP BY user_id HAVING count(*)>1;
SELECT count(*) AS cash_invariant_failures FROM public.wallets WHERE
ledger_balance IN ('NaN'::numeric,'Infinity'::numeric,'-Infinity'::numeric) OR
available_balance IN ('NaN'::numeric,'Infinity'::numeric,'-Infinity'::numeric) OR
reserved_balance IN ('NaN'::numeric,'Infinity'::numeric,'-Infinity'::numeric) OR
reserved_balance<>trunc(reserved_balance,2) OR reserved_balance<0 OR
ledger_balance<>available_balance+reserved_balance;
SELECT count(*) AS ledger_reconciliation_failures FROM public.wallets w
LEFT JOIN (SELECT user_id,sum(amount) AS total FROM public.wallet_transactions GROUP BY user_id) t ON t.user_id=w.user_id
WHERE w.ledger_balance IS DISTINCT FROM coalesce(t.total,0);
SELECT p.oid::regprocedure AS signature,r.rolname,
has_function_privilege(r.oid,p.oid,'EXECUTE') AS can_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace CROSS JOIN pg_roles r
WHERE n.nspname='public' AND p.proname='wallet_apply' AND r.rolname IN ('anon','authenticated','service_role');
-- After up: five-argument helper service-only; four-argument helper not executable
-- by service_role; valid initial-capital index exists; no existing balances change.
-- Verify new-signup 100,000 credit using a DISPOSABLE test database, not by
-- creating production users as an unapproved verification side effect.
