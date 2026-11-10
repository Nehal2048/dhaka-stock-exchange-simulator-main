-- OWNER-REVIEW ONLY. Team must confirm 100,000 BDT for FUTURE signups.
-- One bundle: keyed function + legacy denial + signup function + missing index.
-- Existing columns/reference/key indexes and existing balances are NOT recreated.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';
LOCK TABLE public.wallets, public.wallet_transactions IN SHARE ROW EXCLUSIVE MODE;
DO $preflight$
DECLARE owner_oid oid;
BEGIN
 IF current_user <> 'postgres' THEN RAISE EXCEPTION 'Review/run as postgres'; END IF;
 SELECT oid INTO owner_oid FROM pg_roles WHERE rolname='postgres';
 IF (SELECT proowner FROM pg_proc WHERE oid='public.wallet_apply(uuid,numeric,text,text)'::regprocedure) <> owner_oid
 OR (SELECT proowner FROM pg_proc WHERE oid='public.create_wallet_for_new_user()'::regprocedure) <> owner_oid THEN
  RAISE EXCEPTION 'Function owner differs from reviewed postgres owner; review before continuing';
 END IF;
 IF to_regprocedure('public.wallet_apply(uuid,numeric,text,text,text)') IS NOT NULL
 OR to_regclass('public.wallet_transactions_initial_capital_once') IS NOT NULL THEN
  RAISE EXCEPTION 'Proposal objects already exist: inspect, do not overwrite';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_index WHERE indexrelid='public.wallet_transactions_user_idempotency_unique'::regclass
  AND indisunique AND indisvalid AND indnkeyatts=2
  AND pg_get_indexdef(indexrelid,1,true)='user_id' AND pg_get_indexdef(indexrelid,2,true)='idempotency_key'
  AND pg_get_expr(indpred,indrelid)='(idempotency_key IS NOT NULL)') THEN RAISE EXCEPTION 'Existing idempotency index differs'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_index WHERE indexrelid='public.wallet_transactions_reference_id_unique'::regclass
  AND indisunique AND indisvalid AND indnkeyatts=1 AND pg_get_indexdef(indexrelid,1,true)='reference_id') THEN RAISE EXCEPTION 'Existing reference index differs'; END IF;
 IF EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid='public.wallet_transactions'::regclass AND a.attname='idempotency_key'
  AND (a.attnotnull OR EXISTS (SELECT 1 FROM pg_attrdef d WHERE d.adrelid=a.attrelid AND d.adnum=a.attnum))) THEN RAISE EXCEPTION 'Historical NULL keys/no-default contract differs'; END IF;
 IF EXISTS (SELECT 1 FROM public.wallet_transactions WHERE type='initial_capital' GROUP BY user_id HAVING count(*)>1) THEN RAISE EXCEPTION 'Duplicate initial credits: manual review, no automatic cleanup'; END IF;
 IF EXISTS (SELECT 1 FROM public.wallets WHERE
  ledger_balance IN ('NaN'::numeric,'Infinity'::numeric,'-Infinity'::numeric) OR
  available_balance IN ('NaN'::numeric,'Infinity'::numeric,'-Infinity'::numeric) OR
  reserved_balance IN ('NaN'::numeric,'Infinity'::numeric,'-Infinity'::numeric) OR
  ledger_balance<0 OR available_balance<0 OR reserved_balance < 0 OR reserved_balance<>trunc(reserved_balance,2) OR
  ledger_balance<>available_balance+reserved_balance) THEN RAISE EXCEPTION 'Wallet invariants differ: investigate; no balance repair performed'; END IF;
 IF EXISTS (SELECT 1 FROM public.wallets w LEFT JOIN
  (SELECT user_id,sum(amount) AS total FROM public.wallet_transactions GROUP BY user_id) t ON t.user_id=w.user_id
  WHERE w.ledger_balance IS DISTINCT FROM coalesce(t.total,0)) THEN
  RAISE EXCEPTION 'Ledger reconciliation failed: investigate; no automatic repair performed';
 END IF;
 IF EXISTS (SELECT 1 FROM public.wallets w WHERE NOT EXISTS
  (SELECT 1 FROM public.wallet_transactions t WHERE t.user_id=w.user_id AND t.type='initial_capital')) THEN
  RAISE EXCEPTION 'Wallet without initial credit: owner review required';
 END IF;
 IF EXISTS (SELECT 1 FROM public.wallet_transactions t WHERE NOT EXISTS
  (SELECT 1 FROM public.wallets w WHERE w.user_id=t.user_id)) THEN
  RAISE EXCEPTION 'Ledger row without wallet: owner review required';
 END IF;
END $preflight$;

CREATE UNIQUE INDEX wallet_transactions_initial_capital_once
ON public.wallet_transactions(user_id) WHERE type='initial_capital';

-- New overload requires ALL five parameters. No default key and no ambiguity
-- with the old four-argument interface. p_amount is a POSITIVE boundary amount;
-- withdrawal derives a negative immutable ledger delta internally.
CREATE FUNCTION public.wallet_apply(p_user_id uuid,p_amount numeric,p_type text,p_note text,p_idempotency_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE w public.wallets; entry public.wallet_transactions; delta numeric;
BEGIN
 IF p_user_id IS NULL OR p_amount IS NULL OR p_amount IN ('NaN'::numeric,'Infinity'::numeric,'-Infinity'::numeric)
  OR p_amount<=0 OR p_amount>999999999999.99 OR p_amount<>trunc(p_amount,2) THEN
  RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Amount must be positive, finite, bounded and at most two decimal places';
 END IF;
 IF p_type IS NULL OR p_type NOT IN ('deposit','withdrawal','initial_capital') THEN
  RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Trade and reset operations require their separate approved atomic settlement contracts';
 END IF;
 IF p_idempotency_key IS NULL OR p_idempotency_key !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$' THEN
  RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='One explicit 8-128 character key is required per logical operation';
 END IF;
 IF p_note IS NOT NULL AND char_length(p_note)>500 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Note is too long'; END IF;
 IF p_type='initial_capital' AND (pg_trigger_depth()=0 OR p_amount<>100000 OR p_idempotency_key<>'signup-initial:v1') THEN
  RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Initial capital is restricted to the reviewed signup trigger';
 END IF;
 IF p_type<>'initial_capital' AND p_idempotency_key='signup-initial:v1' THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Reserved provisioning key'; END IF;
 delta := CASE WHEN p_type='withdrawal' THEN -p_amount ELSE p_amount END;

 -- Same-user requests serialize on the one wallet row. No balance read outside
 -- this transaction. Under serializable/repeatable-read, retry SQLSTATE 40001
 -- with the SAME key, never manufacture a new logical request.
 SELECT * INTO w FROM public.wallets WHERE user_id=p_user_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='Wallet not found'; END IF;
 SELECT * INTO entry FROM public.wallet_transactions WHERE user_id=p_user_id AND idempotency_key=p_idempotency_key;
 IF FOUND THEN
  IF entry.type IS DISTINCT FROM p_type OR entry.amount IS DISTINCT FROM delta OR entry.note IS DISTINCT FROM p_note THEN
   RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Idempotency key reused with different parameters';
  END IF;
 ELSE
  -- Replay precedes current funds checks: a successful old withdrawal must
  -- still replay even when later independent withdrawals exhausted funds.
  IF w.ledger_balance IN ('NaN'::numeric,'Infinity'::numeric,'-Infinity'::numeric)
   OR w.available_balance IN ('NaN'::numeric,'Infinity'::numeric,'-Infinity'::numeric)
   OR w.reserved_balance IN ('NaN'::numeric,'Infinity'::numeric,'-Infinity'::numeric)
   OR w.ledger_balance<0 OR w.available_balance<0 OR w.reserved_balance<0 OR w.reserved_balance<>trunc(w.reserved_balance,2)
   OR w.ledger_balance<>w.available_balance+w.reserved_balance THEN
   RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='Wallet cash/reservation invariant failed';
  END IF;
  IF p_type='initial_capital' AND (w.ledger_balance<>0 OR w.available_balance<>0 OR w.reserved_balance<>0
   OR EXISTS (SELECT 1 FROM public.wallet_transactions WHERE user_id=p_user_id)) THEN
   RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='Initial capital requires a new empty wallet';
  END IF;
  IF w.available_balance+delta<0 THEN RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='Insufficient available funds'; END IF;
  UPDATE public.wallets SET ledger_balance=ledger_balance+delta,available_balance=available_balance+delta,updated_at=now()
   WHERE user_id=p_user_id RETURNING * INTO w;
  INSERT INTO public.wallet_transactions(user_id,type,amount,balance_after,note,idempotency_key)
   VALUES(p_user_id,p_type,delta,w.ledger_balance,p_note,p_idempotency_key) RETURNING * INTO entry;
 END IF;
 -- Return ONLY the immutable original transaction. No current wallet fields,
 -- replay flag or new timestamp that would make a retry's response differ.
 RETURN jsonb_build_object('id',entry.id::text,'referenceId',entry.reference_id::text,
  'userId',entry.user_id::text,'type',entry.type,'amount',entry.amount::text,
  'balanceAfter',entry.balance_after::text,'note',entry.note,
  'createdAt',to_char(entry.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
  'idempotencyKey',entry.idempotency_key);
END $function$;
REVOKE ALL ON FUNCTION public.wallet_apply(uuid,numeric,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wallet_apply(uuid,numeric,text,text,text) TO service_role;

-- Return type/signature of legacy interface is preserved, but no unsafe
-- unkeyed writes remain available. No application currently calls this helper.
CREATE OR REPLACE FUNCTION public.wallet_apply(p_user_id uuid,p_amount numeric,p_type text,p_note text DEFAULT NULL)
RETURNS public.wallets LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $legacy$
BEGIN
 RAISE EXCEPTION USING ERRCODE='0A000',MESSAGE='Unkeyed wallet_apply is disabled; use the reviewed five-argument interface';
END $legacy$;
REVOKE ALL ON FUNCTION public.wallet_apply(uuid,numeric,text,text) FROM PUBLIC,anon,authenticated,service_role;

-- FUTURE signups only. Existing trigger is reused, not duplicated. No UPDATE
-- of existing balances and no backfill/recredit/reset occurs in this migration.
CREATE OR REPLACE FUNCTION public.create_wallet_for_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $signup$
BEGIN
 INSERT INTO public.wallets(user_id) VALUES(new.id);
 PERFORM public.wallet_apply(new.id,100000,'initial_capital','Starting virtual capital','signup-initial:v1');
 RETURN new;
END $signup$;
COMMIT;
