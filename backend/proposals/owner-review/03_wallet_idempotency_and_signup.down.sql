-- OWNER-REVIEW rollback to EXPORTED definitions; no existing balances/history changed.
-- Restores the old unkeyed helper and 1,000,000 future-signup policy: requires
-- explicit owner approval; keep application mutations disabled throughout.
BEGIN;
SET LOCAL lock_timeout='5s';
LOCK TABLE public.wallets,public.wallet_transactions IN SHARE ROW EXCLUSIVE MODE;
CREATE OR REPLACE FUNCTION public.create_wallet_for_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into public.wallets (user_id) values (new.id);
  perform public.wallet_apply(new.id, 1000000, 'initial_capital', 'Starting virtual capital');
  return new;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.wallet_apply(p_user_id uuid, p_amount numeric, p_type text, p_note text DEFAULT NULL::text)
 RETURNS wallets
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  w public.wallets;
begin
  update public.wallets
     set ledger_balance    = ledger_balance + p_amount,
         available_balance = available_balance + p_amount,
         updated_at        = now()
   where user_id = p_user_id
     and available_balance + p_amount >= 0
  returning * into w;

  if not found then
    if exists (select 1 from public.wallets where user_id = p_user_id) then
      raise exception 'Insufficient balance';
    end if;
    raise exception 'Wallet not found';
  end if;

  insert into public.wallet_transactions (user_id, type, amount, balance_after, note)
  values (p_user_id, p_type, p_amount, w.ledger_balance, p_note);

  return w;
end;
$function$
;
REVOKE ALL ON FUNCTION public.wallet_apply(uuid,numeric,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wallet_apply(uuid,numeric,text,text) TO service_role;
DROP FUNCTION public.wallet_apply(uuid,numeric,text,text,text);
DROP INDEX public.wallet_transactions_initial_capital_once;
COMMIT;
