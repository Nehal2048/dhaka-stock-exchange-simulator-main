-- Assertion-only. Also called inside the forward transaction.
\set ON_ERROR_STOP on
\ir access_contract.sql
DO $verify$
DECLARE
 role_name text;
 c text;
 t text;
 seq record;
 expected record;
BEGIN
 FOR expected IN SELECT * FROM (VALUES
  ('auth.users','on_auth_user_created','public.handle_new_user()',5),
  ('auth.users','on_auth_user_created_wallet','public.create_wallet_for_new_user()',5),
  ('public.comments','f17_comment_write_access','f17_private.protect_comment()',23),
  ('public.wallet_transactions','f17_cash_write_access','f17_private.protect_cash_entry()',7),
  ('public.profiles','f17_admin_delete_access','f17_private.protect_admin_delete()',11)
 ) AS e(relation_name,trigger_name,routine,trigger_type) LOOP
  IF NOT EXISTS (SELECT FROM pg_proc WHERE oid=to_regprocedure(expected.routine)
   AND proowner='postgres'::regrole AND prosecdef AND 'search_path=""'=ANY(proconfig)) THEN
   RAISE EXCEPTION 'Unexpected enforcement routine owner, mode or search path: %',expected.routine;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_trigger WHERE tgrelid=to_regclass(expected.relation_name)
    AND tgname=expected.trigger_name AND tgfoid=to_regprocedure(expected.routine)
    AND tgtype=expected.trigger_type AND tgenabled='O' AND tgnargs=0 AND tgqual IS NULL
    AND tgconstraint=0 AND NOT tgisinternal AND tgoldtable IS NULL AND tgnewtable IS NULL
    AND tgattr::text='') THEN
   RAISE EXCEPTION 'Missing or altered enforcement trigger: %',expected.trigger_name;
  END IF;
 END LOOP;
 IF (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgrelid IN (
  'auth.users'::regclass,'public.profiles'::regclass,'public.comments'::regclass,
  'public.wallets'::regclass,'public.wallet_transactions'::regclass,'public.trades'::regclass,
  'public.simulator_settings'::regclass))<>5 THEN
  RAISE EXCEPTION 'Unreviewed enforcement trigger';
 END IF;
 IF EXISTS (
  SELECT FROM pg_class WHERE oid IN ('public.profiles'::regclass,'public.simulator_settings'::regclass,
   'public.comments'::regclass,'public.wallets'::regclass,'public.wallet_transactions'::regclass,'public.trades'::regclass)
   AND (NOT relrowsecurity OR relforcerowsecurity OR relowner<>'postgres'::regrole)
 ) OR NOT EXISTS (SELECT FROM pg_namespace WHERE nspname='f17_private' AND nspowner='postgres'::regrole) THEN
  RAISE EXCEPTION 'Unexpected protected relation or private schema ownership and RLS';
 END IF;
 IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='public.simulator_settings'::regclass
   AND conname='f17_starting_capital_bounds' AND contype='c' AND convalidated
   AND regexp_replace(pg_get_expr(conbin,conrelid),'[[:space:]()]','','g')
       = 'starting_capital>=1000::numericANDstarting_capital<=100000000::numeric') THEN
  RAISE EXCEPTION 'Unexpected starting-capital bounds';
 END IF;
 IF (SELECT count(*) FROM public.simulator_settings WHERE id AND starting_capital BETWEEN 1000 AND 100000000)<>1
  OR (SELECT count(*) FROM f17_private.wallet_definition_capture)<>2 THEN
  RAISE EXCEPTION 'F17 settings or wallet capture is incomplete';
 END IF;
 FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
  IF has_schema_privilege(role_name,'f17_private','USAGE,CREATE')
   OR EXISTS (SELECT FROM pg_proc p WHERE pronamespace='f17_private'::regnamespace
      AND (p.proowner<>'postgres'::regrole OR ('search_path=""'=ANY(p.proconfig)) IS DISTINCT FROM true
           OR has_function_privilege(role_name,p.oid,'EXECUTE')))
   OR has_table_privilege(role_name,'f17_private.wallet_definition_capture','SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
   OR has_table_privilege(role_name,'f17_private.admin_audit','SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
   OR has_sequence_privilege(role_name,'f17_private.admin_audit_id_seq','USAGE,SELECT,UPDATE')
   OR has_function_privilege(role_name,'f17_private.allocate_signup_capital(uuid)','EXECUTE')
   OR has_function_privilege(role_name,'public.wallet_apply(uuid,numeric,text,text)','EXECUTE')
   OR has_function_privilege(role_name,'public.create_wallet_for_new_user()','EXECUTE')
   OR has_function_privilege(role_name,'public.handle_new_user()','EXECUTE') THEN
   RAISE EXCEPTION 'Unexpected private/provisioning access for %',role_name;
  END IF;
  IF has_table_privilege(role_name,'public.profiles','DELETE,TRUNCATE,TRIGGER')
   OR has_table_privilege(role_name,'public.simulator_settings','INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER')
   OR has_any_column_privilege(role_name,'public.simulator_settings','INSERT,UPDATE') THEN
   RAISE EXCEPTION 'Unexpected direct profile or settings privileges for %',role_name;
  END IF;
  FOREACH c IN ARRAY ARRAY['role','suspended','suspended_until','comments_restricted_at'] LOOP
   IF has_column_privilege(role_name,'public.profiles',c,'INSERT,UPDATE') THEN
    RAISE EXCEPTION 'Unexpected privileged profile column access for %.%',role_name,c;
   END IF;
  END LOOP;
  FOREACH t IN ARRAY ARRAY['public.wallets','public.wallet_transactions'] LOOP
   IF has_table_privilege(role_name,t,'INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER')
    OR has_any_column_privilege(role_name,t,'INSERT,UPDATE') THEN
    RAISE EXCEPTION 'Unexpected direct wallet writes for % on %',role_name,t;
   END IF;
  END LOOP;
  IF role_name IN ('anon','authenticated') THEN
   FOREACH t IN ARRAY ARRAY['public.comments','public.trades','public.wallets','public.wallet_transactions'] LOOP
    IF has_table_privilege(role_name,t,'TRUNCATE,TRIGGER') THEN
     RAISE EXCEPTION 'Unexpected effective table privilege for % on %',role_name,t;
    END IF;
   END LOOP;
   IF has_table_privilege(role_name,'public.comments','INSERT,UPDATE,DELETE')
    OR has_any_column_privilege(role_name,'public.comments','INSERT,UPDATE') THEN
    RAISE EXCEPTION 'Unexpected direct comment writes for %',role_name;
   END IF;
  END IF;
  FOR seq IN SELECT s.oid,d.refobjid FROM pg_class s
    JOIN pg_depend d ON d.classid='pg_class'::regclass AND d.objid=s.oid
    WHERE s.relkind='S' AND d.deptype IN ('a','i')
     AND d.refobjid IN ('public.comments'::regclass,'public.trades'::regclass,'public.wallet_transactions'::regclass)
  LOOP
   IF (role_name<>'service_role' OR seq.refobjid='public.wallet_transactions'::regclass)
    AND has_sequence_privilege(role_name,seq.oid,'USAGE,SELECT,UPDATE') THEN
    RAISE EXCEPTION 'Unexpected effective sequence access for % on %',role_name,seq.oid::regclass;
   END IF;
  END LOOP;
  IF has_function_privilege(role_name,'public.f17_moderate(uuid,uuid,text,text,uuid,timestamptz,text)','EXECUTE')
      IS DISTINCT FROM (role_name='service_role')
   OR has_function_privilege(role_name,'public.f17_set_starting_capital(uuid,numeric,text,uuid)','EXECUTE')
      IS DISTINCT FROM (role_name='service_role')
   OR has_function_privilege(role_name,'public.wallet_apply(uuid,numeric,text,text,text)','EXECUTE')
      IS DISTINCT FROM (role_name='service_role') THEN
   RAISE EXCEPTION 'Unexpected F17 or wallet function grants for %',role_name;
  END IF;
 END LOOP;
 FOREACH t IN ARRAY ARRAY['public.profiles','public.simulator_settings','public.comments',
                         'public.wallets','public.wallet_transactions','public.trades'] LOOP
  IF NOT has_table_privilege('service_role',t,'SELECT') THEN
   RAISE EXCEPTION 'Required service read access is missing on %',t;
  END IF;
 END LOOP;
 FOREACH c IN ARRAY ARRAY['name','phone','first_name','last_name','avatar_path','updated_at','location'] LOOP
  IF NOT has_column_privilege('service_role','public.profiles',c,'UPDATE') THEN
   RAISE EXCEPTION 'Required service profile edit access is missing: %',c;
  END IF;
 END LOOP;
 IF NOT (has_table_privilege('service_role','public.comments','INSERT')
  AND has_table_privilege('service_role','public.comments','UPDATE')
  AND has_table_privilege('service_role','public.comments','DELETE')) THEN
  RAISE EXCEPTION 'Required service comment mutation privileges are missing';
 END IF;
END
$verify$;
