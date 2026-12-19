-- Shared assertions derived from the exported protection boundaries.
DO $access$
DECLARE
 actor record;
 target record;
 rpc record;
 invariant record;
BEGIN
 FOR actor IN SELECT oid,rolname FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role') LOOP
  IF (SELECT rolbypassrls FROM pg_roles WHERE oid=actor.oid) IS DISTINCT FROM (actor.rolname='service_role') THEN
   RAISE EXCEPTION 'Unexpected RLS bypass attribute for %',actor.rolname;
  END IF;
  FOR target IN SELECT oid,rolname,rolsuper,rolcreaterole,rolcreatedb,rolreplication,rolbypassrls FROM pg_roles
   WHERE oid=actor.oid OR pg_has_role(actor.oid,oid,'USAGE') OR pg_has_role(actor.oid,oid,'SET')
  LOOP
   IF target.rolsuper OR target.rolcreaterole OR target.rolcreatedb OR target.rolreplication
    OR (target.rolbypassrls AND target.oid<>actor.oid)
    OR (target.oid<>actor.oid AND target.rolname IN ('anon','authenticated','service_role')) THEN
    RAISE EXCEPTION 'Unexpected effective role path from % to %',actor.rolname,target.rolname;
   END IF;
   -- A SET-only role must not supply privileges otherwise unavailable to its caller.
   IF target.oid<>actor.oid AND NOT pg_has_role(actor.oid,target.oid,'USAGE')
    AND pg_has_role(actor.oid,target.oid,'SET') THEN
    RAISE EXCEPTION 'Unreviewed SET ROLE path from % to %',actor.rolname,target.rolname;
   END IF;
   FOR rpc IN SELECT to_regprocedure(signature) AS oid FROM (VALUES
    ('public.execute_trade(uuid,text,text,bigint,numeric,text)'),
    ('public.ledger_read_page(uuid,text,date,date,text,text,text,text,integer,jsonb,jsonb,text)')
   ) AS x(signature) LOOP
    IF rpc.oid IS NULL OR has_function_privilege(target.oid,rpc.oid,'EXECUTE')
       IS DISTINCT FROM (target.rolname='service_role') THEN
     RAISE EXCEPTION 'Unexpected trade or ledger execution boundary for %',target.rolname;
    END IF;
   END LOOP;
  END LOOP;
 END LOOP;

 IF NOT EXISTS (
   SELECT FROM pg_policy WHERE polrelid='public.profiles'::regclass
    AND polname='users can read their own profile' AND polcmd='r' AND polpermissive
    AND polroles=ARRAY['authenticated'::regrole::oid] AND polwithcheck IS NULL
    AND regexp_replace(pg_get_expr(polqual,polrelid),'[[:space:]()]','','g')
        = 'SELECTauth.uidASuid=id'
  ) OR EXISTS (SELECT FROM pg_policy WHERE polrelid='public.profiles'::regclass
    AND polname<>'users can read their own profile'
    AND NOT (polname='f17_active_own_profile' AND polcmd='r' AND NOT polpermissive
     AND polroles=ARRAY['authenticated'::regrole::oid] AND polwithcheck IS NULL
     AND regexp_replace(replace(pg_get_expr(polqual,polrelid),'public.',''),'[[:space:]()]','','g')
         ='SELECTf17_can_access_own_accountASf17_can_access_own_account'))
  OR EXISTS (SELECT FROM pg_policy WHERE polrelid IN ('public.wallets'::regclass,
    'public.wallet_transactions'::regclass,'public.simulator_settings'::regclass,
    'public.comments'::regclass,'public.trades'::regclass)) THEN
  RAISE EXCEPTION 'Unexpected profile ownership predicate or protected-table RLS policy';
 END IF;

 FOR invariant IN SELECT * FROM (VALUES
   ('public.simulator_settings','CHECK (id)'),
   ('public.simulator_settings','CHECK ((starting_capital > (0)::numeric))'),
   ('public.wallet_transactions','CHECK ((type = ANY (ARRAY[''initial_capital''::text, ''deposit''::text, ''withdrawal''::text, ''buy''::text, ''sell''::text])))'),
   ('public.wallets','CHECK (((available_balance >= (0)::numeric) AND (available_balance <= ledger_balance)))'),
   ('public.wallets','CHECK ((ledger_balance >= (0)::numeric))'),
   ('public.wallets','CHECK ((reserved_balance >= (0)::numeric))')
 ) AS v(relation_name,definition) LOOP
  IF NOT EXISTS (SELECT FROM pg_constraint c WHERE c.conrelid=to_regclass(invariant.relation_name)
   AND c.contype='c' AND c.convalidated
   AND regexp_replace(pg_get_constraintdef(c.oid),'[[:space:]]','','g')
       = regexp_replace(invariant.definition,'[[:space:]]','','g')) THEN
   RAISE EXCEPTION 'Unexpected hosted validation constraint on %: %',invariant.relation_name,invariant.definition;
  END IF;
 END LOOP;

 IF NOT EXISTS (SELECT FROM pg_index
   WHERE indrelid='public.wallets'::regclass AND indisprimary AND indisvalid
    AND indnkeyatts=1 AND pg_get_indexdef(indexrelid,1,true)='user_id')
  OR NOT EXISTS (SELECT FROM pg_index
   WHERE indrelid='public.simulator_settings'::regclass AND indisprimary AND indisvalid
    AND indnkeyatts=1 AND pg_get_indexdef(indexrelid,1,true)='id')
  OR NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='public.simulator_settings'::regclass
    AND contype='c' AND convalidated AND pg_get_expr(conbin,conrelid)='id')
  OR NOT EXISTS (SELECT FROM pg_attribute WHERE attrelid='public.simulator_settings'::regclass
    AND attname='starting_capital' AND attnotnull AND NOT attisdropped
    AND format_type(atttypid,atttypmod)='numeric(14,2)')
  OR NOT EXISTS (SELECT FROM pg_index WHERE indrelid='public.wallet_transactions'::regclass
   AND indisunique AND indisvalid AND indpred IS NULL AND indnkeyatts=1
   AND pg_get_indexdef(indexrelid,1,true)='reference_id')
  OR NOT EXISTS (SELECT FROM pg_index
   WHERE indrelid='public.wallet_transactions'::regclass AND indisunique AND indisvalid AND indnkeyatts=2
    AND pg_get_indexdef(indexrelid,1,true)='user_id' AND pg_get_indexdef(indexrelid,2,true)='idempotency_key'
    AND pg_get_expr(indpred,indrelid)='(idempotency_key IS NOT NULL)')
  OR NOT EXISTS (SELECT FROM pg_index
   WHERE indrelid='public.wallet_transactions'::regclass AND indisunique AND indisvalid AND indnkeyatts=1
    AND pg_get_indexdef(indexrelid,1,true)='user_id'
    AND pg_get_expr(indpred,indrelid)='(type = ''initial_capital''::text)') THEN
  RAISE EXCEPTION 'Unexpected wallet uniqueness or settings singleton constraint';
 END IF;
END
$access$;
