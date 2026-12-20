-- Verification fingerprints for the supplied hosted function export.
DO $contract$
DECLARE expected record;
BEGIN
 FOR expected IN SELECT * FROM (VALUES
  ('public.create_wallet_for_new_user()','13942f7f385c7406bfe43ddacc952b2f',true,ARRAY['postgres=X/postgres','service_role=X/postgres']::text[]),
  ('public.execute_trade(uuid,text,text,bigint,numeric,text)','a05aa22ad5f273b989ff482fc8945e04',true,ARRAY['postgres=X/postgres','service_role=X/postgres']::text[]),
  ('public.handle_new_user()','1ee5b1db26631efc4faa028d346dc8e5',true,ARRAY['=X/postgres','postgres=X/postgres','anon=X/postgres','authenticated=X/postgres','service_role=X/postgres']::text[]),
  ('public.ledger_read_page(uuid,text,date,date,text,text,text,text,integer,jsonb,jsonb,text)','a4a5b305b8504f0b587071b29420ebc5',false,ARRAY['postgres=X/postgres','service_role=X/postgres']::text[]),
  ('public.wallet_apply(uuid,numeric,text,text)','0c670afc0632d8d2a2d4d5c53b4adfa5',true,ARRAY['postgres=X/postgres']::text[]),
  ('public.wallet_apply(uuid,numeric,text,text,text)','195b8c9c90dcbf1b94b0268cd996f249',true,ARRAY['postgres=X/postgres','service_role=X/postgres']::text[])
 ) AS v(signature,body_md5,definer,acl) LOOP
  IF NOT EXISTS (
   SELECT FROM pg_proc p WHERE p.oid=to_regprocedure(expected.signature)
    AND p.proowner='postgres'::regrole AND p.prosecdef=expected.definer
    AND md5(btrim(replace(p.prosrc,chr(13),''), E' \n\t') )=expected.body_md5
    AND ARRAY(SELECT x::text FROM unnest(p.proacl) x ORDER BY 1)
        = ARRAY(SELECT x FROM unnest(expected.acl) x ORDER BY 1)
    AND p.proconfig=CASE WHEN p.proname='ledger_read_page'
      THEN ARRAY['search_path=""','TimeZone=UTC'] ELSE ARRAY['search_path=""'] END
    AND p.prolang=(SELECT oid FROM pg_language WHERE lanname='plpgsql')
    AND p.prokind='f' AND NOT p.proleakproof AND NOT p.proisstrict
    AND NOT p.proretset AND p.proparallel='u'
    AND p.provolatile=CASE WHEN p.proname='ledger_read_page' THEN 's'::"char" ELSE 'v'::"char" END
    AND p.proargnames IS NOT DISTINCT FROM CASE
      WHEN p.proname='execute_trade' THEN ARRAY['p_user_id','p_symbol','p_side','p_quantity','p_fee_rate','p_idempotency_key']
      WHEN p.proname='ledger_read_page' THEN ARRAY['p_user_id','p_period','p_from','p_to','p_kind','p_type','p_symbol','p_reference','p_limit','p_effective','p_after','p_record_id']
      WHEN p.proname='wallet_apply' AND p.pronargs=4 THEN ARRAY['p_user_id','p_amount','p_type','p_note']
      WHEN p.proname='wallet_apply' THEN ARRAY['p_user_id','p_amount','p_type','p_note','p_idempotency_key']
      ELSE NULL END
    AND pg_get_expr(p.proargdefaults,0) IS NOT DISTINCT FROM CASE
      WHEN p.proname='ledger_read_page' THEN
       E'\'1M\'::text, NULL::date, NULL::date, \'all\'::text, NULL::text, NULL::text, NULL::text, 25, NULL::jsonb, NULL::jsonb, NULL::text'
      WHEN p.proname='wallet_apply' AND p.pronargs=4 THEN 'NULL::text'
      ELSE NULL END
    AND p.prorettype=CASE WHEN p.proname IN ('handle_new_user','create_wallet_for_new_user')
      THEN 'trigger'::regtype WHEN p.proname='wallet_apply' AND p.pronargs=4
      THEN 'public.wallets'::regtype ELSE 'jsonb'::regtype END
  ) THEN RAISE EXCEPTION 'Unexpected hosted function definition or grants: %',expected.signature;
  END IF;
 END LOOP;
END
$contract$;
