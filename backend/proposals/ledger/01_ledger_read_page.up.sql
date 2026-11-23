-- Feature 9 PROPOSAL. Owner review required. No existing settlement functions changed.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

CREATE FUNCTION public.ledger_read_page(
 p_user_id uuid, p_period text DEFAULT '1M', p_from date DEFAULT NULL, p_to date DEFAULT NULL,
 p_kind text DEFAULT 'all', p_type text DEFAULT NULL, p_symbol text DEFAULT NULL,
 p_reference text DEFAULT NULL, p_limit integer DEFAULT 25, p_effective jsonb DEFAULT NULL,
 p_after jsonb DEFAULT NULL, p_record_id text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER
SET search_path = '' SET timezone = 'UTC'
AS $ledger$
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
$ledger$;

REVOKE ALL ON FUNCTION public.ledger_read_page(uuid,text,date,date,text,text,text,text,integer,jsonb,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ledger_read_page(uuid,text,date,date,text,text,text,text,integer,jsonb,jsonb,text) TO service_role;
COMMENT ON FUNCTION public.ledger_read_page(uuid,text,date,date,text,text,text,text,integer,jsonb,jsonb,text)
 IS 'Feature 9: backend-only owner-scoped, read-only ledger. Owner must come from authenticated backend principal.';
COMMIT;
