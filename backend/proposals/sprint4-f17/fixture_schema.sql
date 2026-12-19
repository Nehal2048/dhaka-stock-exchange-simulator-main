-- DISPOSABLE FIXTURE ONLY. Applied after backend/tests/database/fixture.sql.
ALTER TABLE auth.users ADD COLUMN last_sign_in_at timestamptz;
ALTER POLICY "users can read their own profile" ON public.profiles USING ((SELECT auth.uid())=id);
ALTER TABLE public.profiles ADD COLUMN suspended boolean NOT NULL DEFAULT false;
REVOKE ALL ON public.profiles,public.wallets,public.wallet_transactions FROM anon,authenticated;
REVOKE UPDATE(phone) ON public.profiles FROM authenticated;
GRANT SELECT ON public.profiles TO authenticated;
CREATE UNIQUE INDEX wallet_transactions_initial_capital_once ON public.wallet_transactions(user_id) WHERE type='initial_capital';
CREATE INDEX ledger_wallet_user_time_id_idx ON public.wallet_transactions(user_id,created_at DESC,id DESC);

CREATE TABLE public.simulator_settings (
 id boolean PRIMARY KEY DEFAULT true CHECK(id),
 starting_capital numeric(14,2) NOT NULL DEFAULT 100000 CHECK(starting_capital>0),
 updated_by uuid REFERENCES auth.users ON DELETE SET NULL, updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.simulator_settings DEFAULT VALUES;
CREATE TABLE public.companies(symbol text PRIMARY KEY);
INSERT INTO public.companies VALUES ('GP');
CREATE TABLE public.daily_quotes(symbol text REFERENCES public.companies, session_date date, ltp numeric(12,2),
 PRIMARY KEY(symbol,session_date));
INSERT INTO public.daily_quotes VALUES ('GP',current_date,30);
CREATE TABLE public.holdings(
 user_id uuid REFERENCES auth.users ON DELETE CASCADE, symbol text REFERENCES public.companies,
 quantity bigint NOT NULL CHECK(quantity>0), saleable_quantity bigint NOT NULL CHECK(saleable_quantity BETWEEN 0 AND quantity),
 average_cost numeric(14,4) NOT NULL, PRIMARY KEY(user_id,symbol)
);
CREATE TABLE public.trades(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE,
 symbol text NOT NULL REFERENCES public.companies, side text NOT NULL CHECK(side IN ('buy','sell')),
 quantity bigint NOT NULL CHECK(quantity>0), price numeric(12,2) NOT NULL CHECK(price>0),
 fee numeric(12,2) NOT NULL DEFAULT 0 CHECK(fee>=0), total numeric(18,2) NOT NULL,
 realized_pnl numeric(18,2), created_at timestamptz NOT NULL DEFAULT now(), idempotency_key text
);
CREATE UNIQUE INDEX trades_user_idempotency_unique ON public.trades(user_id,idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX ledger_trades_user_time_id_idx ON public.trades(user_id,created_at DESC,id DESC);
CREATE TABLE public.comments(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 user_id uuid NOT NULL REFERENCES public.profiles ON DELETE CASCADE,
 symbol text NOT NULL REFERENCES public.companies ON DELETE CASCADE,
 body text NOT NULL CHECK(char_length(btrim(body)) BETWEEN 1 AND 1000),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz
);
ALTER TABLE public.simulator_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.holdings ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.simulator_settings,public.comments,public.trades,public.holdings
 TO anon,authenticated,service_role;
GRANT USAGE,SELECT,UPDATE ON SEQUENCE public.comments_id_seq,public.trades_id_seq,public.wallet_transactions_id_seq
 TO anon,authenticated,service_role;
