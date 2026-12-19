-- Derived from the verified deployed keyed function. Signup is handled privately.
CREATE OR REPLACE FUNCTION public.wallet_apply(p_user_id uuid, p_amount numeric, p_type text, p_note text, p_idempotency_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE w public.wallets; entry public.wallet_transactions; delta numeric;
BEGIN
 IF p_user_id IS NULL OR p_amount IS NULL OR p_amount IN ('NaN'::numeric,'Infinity'::numeric,'-Infinity'::numeric)
  OR p_amount<=0 OR p_amount>999999999999.99 OR p_amount<>trunc(p_amount,2) THEN
  RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Amount must be positive, finite, bounded and at most two decimal places';
 END IF;
 IF p_type IS NULL OR p_type NOT IN ('deposit','withdrawal') THEN
  RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Trade and reset operations require their separate approved atomic settlement contracts';
 END IF;
 IF p_idempotency_key IS NULL OR p_idempotency_key !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$' THEN
  RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='One explicit 8-128 character key is required per logical operation';
 END IF;
 IF p_note IS NOT NULL AND char_length(p_note)>500 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Note is too long'; END IF;
 IF p_idempotency_key='signup-initial:v1' THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Reserved provisioning key'; END IF;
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
