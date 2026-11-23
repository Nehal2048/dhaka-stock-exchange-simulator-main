// Synthetic PostgreSQL only. No URLs, credentials, files or Supabase connection.
exports.owner = '11111111-1111-4111-8111-111111111111';
exports.other = '22222222-2222-4222-8222-222222222222';
exports.setup = async function (db) {
  await db.exec(`
 CREATE ROLE anon NOLOGIN;CREATE ROLE authenticated NOLOGIN;CREATE ROLE service_role NOLOGIN BYPASSRLS;
 GRANT USAGE ON SCHEMA public TO anon,authenticated,service_role;
 CREATE TABLE public.wallet_transactions(id bigint PRIMARY KEY,user_id uuid NOT NULL,type text NOT NULL,amount numeric NOT NULL,balance_after numeric NOT NULL,note text,created_at timestamptz NOT NULL,reference_id uuid NOT NULL DEFAULT gen_random_uuid(),idempotency_key text);
 CREATE TABLE public.trades(id bigint PRIMARY KEY,user_id uuid NOT NULL,symbol text NOT NULL,side text NOT NULL,quantity bigint NOT NULL,price numeric NOT NULL,fee numeric NOT NULL,total numeric NOT NULL,realized_pnl numeric,created_at timestamptz NOT NULL,idempotency_key text);
 CREATE UNIQUE INDEX trades_user_idempotency_unique ON public.trades(user_id,idempotency_key) WHERE idempotency_key IS NOT NULL;
 CREATE UNIQUE INDEX wallet_transactions_user_idempotency_unique ON public.wallet_transactions(user_id,idempotency_key) WHERE idempotency_key IS NOT NULL;
 CREATE UNIQUE INDEX wallet_transactions_reference_id_unique ON public.wallet_transactions(reference_id);
 CREATE INDEX ledger_wallet_user_time_id_idx ON public.wallet_transactions(user_id,created_at DESC,id DESC);
 CREATE INDEX ledger_trades_user_time_id_idx ON public.trades(user_id,created_at DESC,id DESC);
 ALTER TABLE public.trades ENABLE ROW LEVEL SECURITY;ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;
 GRANT SELECT ON public.trades,public.wallet_transactions TO service_role,authenticated;
 INSERT INTO public.wallet_transactions(id,user_id,type,amount,balance_after,created_at)
 SELECT 9007199254000000::bigint+g,'${exports.owner}','deposit',1.01,1000000.99,'2020-01-01'::timestamptz+g*interval '1 second' FROM generate_series(1,650) g;
 INSERT INTO public.trades(id,user_id,symbol,side,quantity,price,fee,total,realized_pnl,created_at,idempotency_key)
 SELECT 9007199254740993::bigint+g,'${exports.owner}',CASE WHEN g%2=0 THEN 'GP' ELSE 'BATBC' END,
 CASE WHEN g%2=0 THEN 'buy' ELSE 'sell' END,2,10.00,0.08,CASE WHEN g%2=0 THEN 20.08 ELSE 19.92 END,
 CASE WHEN g%2=0 THEN NULL ELSE 0.00 END,'2021-01-01'::timestamptz+(g/3)*interval '0.000001 second','order-key-'||g FROM generate_series(1,300) g;
 INSERT INTO public.wallet_transactions(id,user_id,type,amount,balance_after,created_at,idempotency_key)
 SELECT 1000+g,'${exports.owner}',CASE WHEN g%2=0 THEN 'buy' ELSE 'sell' END,
 CASE WHEN g%2=0 THEN -20.08 ELSE 19.92 END,1000000.99,'2021-01-01'::timestamptz+(g/3)*interval '0.000001 second','trade:order-key-'||g FROM generate_series(1,300) g;
 INSERT INTO public.trades VALUES
 (1,'${exports.owner}','GP','buy',1,10,0,10,NULL,'2022-01-01','missing-key'),
 (2,'${exports.owner}','GP','buy',1,10,0,10,NULL,'2022-01-01','wrong-amount'),
 (3,'${exports.owner}','GP','buy',1,10,0,10,NULL,'2022-01-01',NULL),
 (4,'${exports.owner}','GP','sell',1,10,0,10,0,'2022-01-01','wrong-side'),
 (5,'${exports.owner}','GP','buy',1,10,0,10,NULL,'2022-01-01','zero-fee'),
 (6,'${exports.other}','GP','buy',1,10,0,10,NULL,'2022-01-01','missing-key');
 INSERT INTO public.wallet_transactions(id,user_id,type,amount,balance_after,created_at,idempotency_key) VALUES
 (2001,'${exports.owner}','buy',-9,100,'2022-01-01','trade:wrong-amount'),
 (2002,'${exports.owner}','buy',10,100,'2022-01-01','trade:wrong-side'),
 (2003,'${exports.owner}','buy',-10,100,'2022-01-01','trade:zero-fee'),
 (2004,'${exports.other}','buy',-10,100,'2022-01-01','trade:missing-key'),
 (2005,'${exports.owner}','initial_capital',100000,100000,'2019-01-01',NULL),
 (2006,'${exports.owner}','withdrawal',-1.01,99998.99,'2019-01-02',NULL);
 `);
};
exports.rpc = async function (db, args) {
  const values = [
    args.p_user_id,
    args.p_period ?? '1M',
    args.p_from ?? null,
    args.p_to ?? null,
    args.p_kind ?? 'all',
    args.p_type ?? null,
    args.p_symbol ?? null,
    args.p_reference ?? null,
    args.p_limit ?? 25,
    args.p_effective ?? null,
    args.p_after ?? null,
    args.p_record_id ?? null,
  ];
  const result = await db.query(
    'SELECT public.ledger_read_page($1::uuid,$2::text,$3::date,$4::date,$5::text,$6::text,$7::text,$8::text,$9::integer,$10::jsonb,$11::jsonb,$12::text) AS result',
    values,
  );
  return result.rows[0].result;
};
