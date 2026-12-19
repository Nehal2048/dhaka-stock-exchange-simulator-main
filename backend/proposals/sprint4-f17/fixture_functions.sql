-- DISPOSABLE FIXTURE ONLY. Function definitions from the verified hosted snapshot.
CREATE OR REPLACE FUNCTION public.create_wallet_for_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 INSERT INTO public.wallets(user_id) VALUES(new.id);
 PERFORM public.wallet_apply(new.id,100000,'initial_capital','Starting virtual capital','signup-initial:v1');
 RETURN new;
END $function$;
REVOKE ALL ON FUNCTION public.create_wallet_for_new_user() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.create_wallet_for_new_user() TO service_role;

CREATE OR REPLACE FUNCTION public.execute_trade(p_user_id uuid, p_symbol text, p_side text, p_quantity bigint, p_fee_rate numeric, p_idempotency_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 w public.wallets;
 h public.holdings;
 t public.trades;
 e public.wallet_transactions;
 v_symbol text := upper(p_symbol);
 v_cash_key text := 'trade:' || p_idempotency_key;
 v_price numeric;
 v_gross numeric;
 v_fee numeric;
 v_total numeric;
 v_pnl numeric;
BEGIN
 IF p_user_id IS NULL OR p_symbol IS NULL OR p_side NOT IN ('buy', 'sell') THEN
  RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Side must be buy or sell';
 END IF;
 IF p_quantity IS NULL OR p_quantity < 1 OR p_quantity > 10000000 THEN
  RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Quantity must be a whole number from 1 to 10,000,000';
 END IF;
 IF p_fee_rate IS NULL OR p_fee_rate IN ('NaN'::numeric, 'Infinity'::numeric) OR p_fee_rate < 0 OR p_fee_rate > 0.02 THEN
  RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Fee rate must be between 0 and 2%';
 END IF;
 -- 120 characters max so the prefixed cash-ledger key stays within 128.
 IF p_idempotency_key IS NULL OR p_idempotency_key !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,119}$' THEN
  RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'One explicit 8-120 character key is required per trade';
 END IF;

 -- All of one user's cash changes serialize on their wallet row (same as wallet_apply).
 SELECT * INTO w FROM public.wallets WHERE user_id = p_user_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'Wallet not found'; END IF;

 -- Replay: the same key returns the original trade, never a second one.
 SELECT * INTO t FROM public.trades WHERE user_id = p_user_id AND idempotency_key = p_idempotency_key;
 IF FOUND THEN
  IF t.symbol <> v_symbol OR t.side <> p_side OR t.quantity <> p_quantity THEN
   RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Idempotency key reused with different parameters';
  END IF;
  SELECT * INTO e FROM public.wallet_transactions WHERE user_id = p_user_id AND idempotency_key = v_cash_key;
 ELSE
  IF w.ledger_balance <> w.available_balance + w.reserved_balance OR w.available_balance < 0 OR w.reserved_balance < 0 THEN
   RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Wallet cash/reservation invariant failed';
  END IF;

  -- Price comes from the database, never from the caller.
  SELECT ltp INTO v_price FROM public.daily_quotes WHERE symbol = v_symbol ORDER BY session_date DESC LIMIT 1;
  IF NOT FOUND OR v_price IS NULL OR v_price <= 0 THEN
   RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'No price available for this company';
  END IF;
  v_gross := round(p_quantity * v_price, 2);
  v_fee := round(v_gross * p_fee_rate, 2);

  IF p_side = 'buy' THEN
   v_total := v_gross + v_fee;
   IF v_total > 999999999999.99 THEN RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Trade is too large'; END IF;
   IF w.available_balance < v_total THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Insufficient available funds';
   END IF;
   UPDATE public.wallets
      SET ledger_balance = ledger_balance - v_total, available_balance = available_balance - v_total, updated_at = now()
    WHERE user_id = p_user_id RETURNING * INTO w;
   INSERT INTO public.wallet_transactions (user_id, type, amount, balance_after, note, idempotency_key)
   VALUES (p_user_id, 'buy', -v_total, w.ledger_balance,
           format('Bought %s %s @ %s', p_quantity, v_symbol, v_price), v_cash_key)
   RETURNING * INTO e;
   -- Average cost includes the buy fee.
   INSERT INTO public.holdings AS hh (user_id, symbol, quantity, saleable_quantity, average_cost)
   VALUES (p_user_id, v_symbol, p_quantity, p_quantity, v_total / p_quantity)
   ON CONFLICT (user_id, symbol) DO UPDATE
     SET average_cost = (hh.quantity * hh.average_cost + v_total) / (hh.quantity + p_quantity),
         quantity = hh.quantity + p_quantity,
         saleable_quantity = hh.saleable_quantity + p_quantity;
  ELSE
   SELECT * INTO h FROM public.holdings WHERE user_id = p_user_id AND symbol = v_symbol FOR UPDATE;
   IF NOT FOUND OR h.saleable_quantity < p_quantity THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Not enough saleable shares';
   END IF;
   v_total := v_gross - v_fee;
   IF v_total <= 0 THEN RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Sale is too small to cover the fee'; END IF;
   v_pnl := round(v_total - h.average_cost * p_quantity, 2);
   IF h.quantity = p_quantity THEN
    DELETE FROM public.holdings WHERE user_id = p_user_id AND symbol = v_symbol;
   ELSE
    UPDATE public.holdings
       SET quantity = quantity - p_quantity, saleable_quantity = saleable_quantity - p_quantity
     WHERE user_id = p_user_id AND symbol = v_symbol;
   END IF;
   UPDATE public.wallets
      SET ledger_balance = ledger_balance + v_total, available_balance = available_balance + v_total, updated_at = now()
    WHERE user_id = p_user_id RETURNING * INTO w;
   INSERT INTO public.wallet_transactions (user_id, type, amount, balance_after, note, idempotency_key)
   VALUES (p_user_id, 'sell', v_total, w.ledger_balance,
           format('Sold %s %s @ %s', p_quantity, v_symbol, v_price), v_cash_key)
   RETURNING * INTO e;
  END IF;

  INSERT INTO public.trades (user_id, symbol, side, quantity, price, fee, total, realized_pnl, idempotency_key)
  VALUES (p_user_id, v_symbol, p_side, p_quantity, v_price, v_fee, v_total, v_pnl, p_idempotency_key)
  RETURNING * INTO t;
 END IF;

 -- Exact decimals as text, like wallet_apply.
 RETURN jsonb_build_object(
  'id', t.id::text, 'symbol', t.symbol, 'side', t.side, 'quantity', t.quantity::text,
  'price', t.price::text, 'fee', t.fee::text, 'total', t.total::text,
  'realizedPnl', t.realized_pnl::text,
  'createdAt', to_char(t.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
  'idempotencyKey', t.idempotency_key,
  'balanceAfter', e.balance_after::text, 'cashReferenceId', e.reference_id::text);
END $function$;
REVOKE ALL ON FUNCTION public.execute_trade(uuid,text,text,bigint,numeric,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.execute_trade(uuid,text,text,bigint,numeric,text) TO service_role;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into public.profiles (id, name, phone)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'name', ''), split_part(new.email, '@', 1)),
    nullif(new.raw_user_meta_data ->> 'phone', '')
  );
  return new;
end;
$function$;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO PUBLIC;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO anon;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO authenticated;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO service_role;

CREATE OR REPLACE FUNCTION public.ledger_read_page(p_user_id uuid, p_period text DEFAULT '1M'::text, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date, p_kind text DEFAULT 'all'::text, p_type text DEFAULT NULL::text, p_symbol text DEFAULT NULL::text, p_reference text DEFAULT NULL::text, p_limit integer DEFAULT 25, p_effective jsonb DEFAULT NULL::jsonb, p_after jsonb DEFAULT NULL::jsonb, p_record_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
 SET "TimeZone" TO 'UTC'
AS $function$
DECLARE
 v_anchor timestamptz; v_from timestamptz; v_until timestamptz; v_result jsonb;
BEGIN
 IF p_user_id IS NULL OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
 OR p_period IS NULL OR p_period NOT IN ('1D','1W','1M','1Y','all','custom')
 OR p_kind IS NULL OR p_kind NOT IN ('all','cash','shares')
 OR (p_type IS NOT NULL AND p_type NOT IN ('initial_capital','deposit','withdrawal','buy','sell','other'))
 OR (p_symbol IS NOT NULL AND p_symbol !~ '^[A-Z0-9]{1,15}$')
 OR (p_kind='shares' AND p_type IS NOT NULL AND p_type NOT IN ('buy','sell'))
 OR (p_period='custom' AND p_from IS NULL AND p_to IS NULL)
 OR (p_period<>'custom' AND (p_from IS NOT NULL OR p_to IS NOT NULL))
 OR (p_from IS NOT NULL AND p_to IS NOT NULL AND p_from>p_to)
 OR (p_record_id IS NOT NULL AND p_record_id !~ '^(cash|shares):[1-9][0-9]{0,18}$')
 OR (p_reference IS NOT NULL AND p_reference !~ '^((cash|shares):[1-9][0-9]{0,18}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$')
 THEN RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid ledger request'; END IF;
 IF p_effective IS NULL THEN
  IF p_after IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Continuation requires effective bounds'; END IF;
  v_anchor := statement_timestamp();
  v_until := v_anchor;
  v_from := CASE p_period
   WHEN '1D' THEN v_anchor - interval '24 hours'
   WHEN '1W' THEN v_anchor - interval '7 days'
   WHEN '1M' THEN v_anchor - interval '1 month'
   WHEN '1Y' THEN v_anchor - interval '1 year'
   WHEN 'custom' THEN p_from::timestamptz
   ELSE NULL END;
  IF p_period='custom' AND p_to IS NOT NULL THEN v_until:=least(v_anchor,(p_to+1)::timestamptz); END IF;
 ELSE
  IF p_effective->>'period' IS DISTINCT FROM p_period THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Period changed'; END IF;
  v_anchor := (p_effective->>'anchor')::timestamptz;
  v_from := (p_effective->>'from')::timestamptz;
  v_until := (p_effective->>'until')::timestamptz;
  IF v_anchor IS NULL OR v_until IS NULL OR v_until>v_anchor OR v_anchor>statement_timestamp()
   OR NOT isfinite(v_anchor) OR NOT isfinite(v_until) OR (v_from IS NOT NULL AND NOT isfinite(v_from))
  THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Invalid ledger bounds'; END IF;
 END IF;
 IF p_after IS NOT NULL AND (
  coalesce(p_after->>'rank','') NOT IN ('0','1')
  OR coalesce(p_after->>'id','') !~ '^[1-9][0-9]{0,18}$'
  OR p_after->>'date' IS NULL
 ) THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Invalid continuation key'; END IF;

 WITH cash_candidates AS MATERIALIZED (
  SELECT w.id,w.created_at,1 AS rank,'cash'::text AS kind,
   CASE WHEN w.type IN ('buy','sell') AND left(w.idempotency_key,6)='trade:'
    THEN substring(w.idempotency_key FROM 7) ELSE NULL END AS trade_key,
   w.type,w.amount,w.balance_after,w.note,w.reference_id,
   NULL::text AS symbol,NULL::bigint AS quantity,NULL::numeric AS price,
   NULL::numeric AS fee,NULL::numeric AS total,NULL::numeric AS realized_pnl
  FROM public.wallet_transactions w
  WHERE w.user_id=p_user_id AND p_kind IN ('all','cash')
   AND (p_record_id IS NULL OR p_record_id='cash:'||w.id::text)
   AND (p_record_id IS NOT NULL OR ((v_from IS NULL OR w.created_at>=v_from) AND w.created_at<v_until))
   AND (p_type IS NULL OR CASE WHEN p_type='other' THEN w.type NOT IN ('initial_capital','deposit','withdrawal','buy','sell') ELSE w.type=p_type END)
   AND (p_reference IS NULL OR p_reference='cash:'||w.id::text OR p_reference=w.reference_id::text)
   AND (p_symbol IS NULL OR EXISTS (
    SELECT 1 FROM public.trades t WHERE t.user_id=p_user_id
     AND left(w.idempotency_key,6)='trade:' AND t.idempotency_key=substring(w.idempotency_key FROM 7)
     AND t.symbol=p_symbol AND t.side=w.type
     AND w.amount=CASE t.side WHEN 'buy' THEN -t.total ELSE t.total END
     AND t.total=round(t.quantity*t.price,2)+CASE t.side WHEN 'buy' THEN t.fee ELSE -t.fee END
   ))
   AND (p_after IS NULL OR (w.created_at,1,w.id)<((p_after->>'date')::timestamptz,(p_after->>'rank')::integer,(p_after->>'id')::bigint))
  ORDER BY w.created_at DESC,w.id DESC LIMIT p_limit+1
 ), trade_candidates AS MATERIALIZED (
  SELECT t.id,t.created_at,0 AS rank,'shares'::text AS kind,t.idempotency_key AS trade_key,
   t.side AS type,NULL::numeric AS amount,NULL::numeric AS balance_after,NULL::text AS note,NULL::uuid AS reference_id,
   t.symbol,t.quantity,t.price,t.fee,t.total,t.realized_pnl
  FROM public.trades t
  WHERE t.user_id=p_user_id AND p_kind IN ('all','shares')
   AND (p_record_id IS NULL OR p_record_id='shares:'||t.id::text)
   AND (p_record_id IS NOT NULL OR ((v_from IS NULL OR t.created_at>=v_from) AND t.created_at<v_until))
   AND (p_type IS NULL OR t.side=p_type)
   AND (p_reference IS NULL OR p_reference='shares:'||t.id::text)
   AND (p_symbol IS NULL OR t.symbol=p_symbol)
   AND (p_after IS NULL OR (t.created_at,0,t.id)<((p_after->>'date')::timestamptz,(p_after->>'rank')::integer,(p_after->>'id')::bigint))
  ORDER BY t.created_at DESC,t.id DESC LIMIT p_limit+1
 ), merged AS MATERIALIZED (
  SELECT * FROM cash_candidates UNION ALL SELECT * FROM trade_candidates
 ), bounded AS MATERIALIZED (
  SELECT * FROM merged ORDER BY created_at DESC,rank DESC,id DESC LIMIT p_limit+1
 ), emitted AS (
  SELECT * FROM bounded ORDER BY created_at DESC,rank DESC,id DESC LIMIT p_limit
 ), linked AS (
  SELECT c.*,t.n AS trade_count,t.trade_id,t.trade_symbol,t.side,t.trade_total,t.trade_price,t.trade_quantity,t.trade_fee,
   w.n AS cash_count,w.cash_id,w.cash_type,w.cash_amount,w.cash_reference,
   CASE
    WHEN c.trade_key IS NULL THEN 'unavailable'
    WHEN t.n>1 OR w.n>1 THEN 'ambiguous'
    WHEN c.kind='cash' AND t.n=0 THEN 'missing'
    WHEN c.kind='shares' AND w.n=0 THEN 'missing'
    WHEN t.n<>1 OR w.n<>1 THEN 'inconsistent'
    WHEN t.side IS DISTINCT FROM w.cash_type
     OR w.cash_amount IS DISTINCT FROM CASE t.side WHEN 'buy' THEN -t.trade_total WHEN 'sell' THEN t.trade_total END
     OR t.trade_total IS DISTINCT FROM round(t.trade_quantity*t.trade_price,2)+CASE t.side WHEN 'buy' THEN t.trade_fee WHEN 'sell' THEN -t.trade_fee END
     OR t.trade_total IS NULL OR t.trade_price IS NULL OR t.trade_fee IS NULL
     THEN 'inconsistent'
    ELSE 'verified'
   END AS status
  FROM emitted c
  CROSS JOIN LATERAL (
   SELECT count(*) n,min(t.id) trade_id,min(t.symbol) trade_symbol,min(t.side) side,
    min(t.total) trade_total,min(t.price) trade_price,min(t.quantity) trade_quantity,min(t.fee) trade_fee
   FROM public.trades t WHERE t.user_id=p_user_id AND t.idempotency_key IS NOT NULL AND t.idempotency_key=c.trade_key
  ) t
  CROSS JOIN LATERAL (
   SELECT count(*) n,min(w.id) cash_id,min(w.type) cash_type,min(w.amount) cash_amount,min(w.reference_id::text) cash_reference
   FROM public.wallet_transactions w WHERE w.user_id=p_user_id AND w.idempotency_key IS NOT NULL AND w.idempotency_key='trade:'||c.trade_key
  ) w
 ), entries AS (
  SELECT created_at,rank,id,jsonb_build_object(
   'id',kind||':'||id::text,'sourceId',id::text,'sourceRank',rank,
   'date',to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
   'kind',kind,'type',type,'category',CASE WHEN type IN ('initial_capital','deposit','withdrawal','buy','sell') THEN type ELSE 'other' END,
   'symbol',CASE WHEN kind='shares' THEN symbol WHEN status='verified' THEN trade_symbol ELSE NULL END,
   'quantity',CASE WHEN kind='shares' THEN CASE type WHEN 'sell' THEN -quantity ELSE quantity END::text ELSE NULL END,
   'amount',amount::text,'balanceAfter',balance_after::text,'fee',fee::text,'price',price::text,'total',total::text,'realizedPnl',realized_pnl::text,
   'reference',CASE WHEN kind='cash' THEN reference_id::text ELSE id::text END,'note',note,
   'settlement',jsonb_build_object('status',status,
    'tradeId',CASE WHEN trade_count=1 THEN trade_id::text ELSE NULL END,
    'cashTransactionId',CASE WHEN cash_count=1 THEN cash_id::text ELSE NULL END,
    'cashReferenceId',CASE WHEN cash_count=1 THEN cash_reference ELSE NULL END,
    'relatedRecordId',CASE WHEN status='verified' THEN CASE WHEN kind='cash' THEN 'shares:'||trade_id::text ELSE 'cash:'||cash_id::text END ELSE NULL END,
    'method','owner-and-trade-prefixed-idempotency-key')
  ) AS body FROM linked
 )
 SELECT jsonb_build_object(
  'entries',coalesce((SELECT jsonb_agg(body ORDER BY created_at DESC,rank DESC,id DESC) FROM entries),'[]'::jsonb),
  'hasMore',(SELECT count(*)>p_limit FROM bounded),
  'effective',jsonb_build_object('period',p_period,
   'anchor',to_char(v_anchor AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
   'from',CASE WHEN v_from IS NULL THEN NULL ELSE to_char(v_from AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') END,
   'until',to_char(v_until AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'))
 ) INTO v_result;
 RETURN v_result;
END
$function$;
REVOKE ALL ON FUNCTION public.ledger_read_page(uuid,text,date,date,text,text,text,text,integer,jsonb,jsonb,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.ledger_read_page(uuid,text,date,date,text,text,text,text,integer,jsonb,jsonb,text) TO service_role;

CREATE OR REPLACE FUNCTION public.wallet_apply(p_user_id uuid, p_amount numeric, p_type text, p_note text DEFAULT NULL::text)
 RETURNS wallets
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 RAISE EXCEPTION USING ERRCODE='0A000',MESSAGE='Unkeyed wallet_apply is disabled; use the reviewed five-argument interface';
END $function$;
REVOKE ALL ON FUNCTION public.wallet_apply(uuid,numeric,text,text) FROM PUBLIC,anon,authenticated,service_role;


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
REVOKE ALL ON FUNCTION public.wallet_apply(uuid,numeric,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.wallet_apply(uuid,numeric,text,text,text) TO service_role;
