-- OWNER REVIEW ONLY: PostgreSQL 17.x. Do not execute on shared Supabase yet.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';
DO $preflight$
DECLARE obj regclass; f regprocedure; role_oid oid;
BEGIN
 IF current_user<>'postgres' OR session_user<>'postgres' THEN RAISE EXCEPTION 'Run in a dedicated postgres session'; END IF;
 IF current_setting('server_version_num')::int NOT BETWEEN 170000 AND 179999 THEN RAISE EXCEPTION 'Review required for a different PostgreSQL major version'; END IF;
 FOREACH obj IN ARRAY ARRAY['public.profiles'::regclass,'public.wallets'::regclass,'public.wallet_transactions'::regclass] LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_class WHERE oid=obj AND relowner=(SELECT oid FROM pg_roles WHERE rolname='postgres') AND relrowsecurity) THEN RAISE EXCEPTION 'Unexpected owner/RLS on %',obj; END IF;
  -- Exact reversible boundary: only owner-origin grants may be changed. Grants
  -- originating elsewhere or downstream grant chains require separate review.
  IF EXISTS(SELECT 1 FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a
    WHERE c.oid=obj AND (a.grantor<>c.relowner OR
      (a.is_grantable AND (a.grantee=0 OR a.grantee IN(SELECT oid FROM pg_roles WHERE rolname IN('anon','authenticated')))))) THEN
    RAISE EXCEPTION 'Non-owner grantor or client grant option on %; review dependencies before migration',obj;
  END IF;
  IF EXISTS(SELECT 1 FROM pg_attribute c CROSS JOIN LATERAL aclexplode(c.attacl) a
    WHERE c.attrelid=obj AND c.attnum>0 AND NOT c.attisdropped AND
    (a.grantor<>(SELECT relowner FROM pg_class WHERE oid=obj) OR
     (a.is_grantable AND (a.grantee=0 OR a.grantee IN(SELECT oid FROM pg_roles WHERE rolname IN('anon','authenticated')))))) THEN
    RAISE EXCEPTION 'Column grantor/grant-option dependency on %',obj;
  END IF;
 END LOOP;
 FOREACH f IN ARRAY ARRAY['public.handle_new_user()'::regprocedure,'public.create_wallet_for_new_user()'::regprocedure,'public.wallet_apply(uuid,numeric,text,text)'::regprocedure] LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND prosecdef AND proowner=(SELECT oid FROM pg_roles WHERE rolname='postgres')) THEN RAISE EXCEPTION 'Provisioning function owner/security changed: %',f; END IF;
  FOREACH obj IN ARRAY ARRAY['public.profiles'::regclass,'public.wallets'::regclass,'public.wallet_transactions'::regclass] LOOP
   IF NOT has_table_privilege('postgres',obj,'SELECT') OR NOT has_table_privilege('postgres',obj,'INSERT') OR NOT has_table_privilege('postgres',obj,'UPDATE') THEN RAISE EXCEPTION 'Provisioning owner lacks required access'; END IF;
  END LOOP;
 END LOOP;
END $preflight$;
-- Transaction-local snapshots only; no persistent tables/data changes.
CREATE TEMP TABLE toha_service_before ON COMMIT DROP AS
SELECT c.oid AS object_oid,p.privilege,has_table_privilege('service_role',c.oid,p.privilege) AS allowed
FROM pg_class c CROSS JOIN (VALUES('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER'),('MAINTAIN')) p(privilege)
WHERE c.oid IN('public.profiles'::regclass,'public.wallets'::regclass,'public.wallet_transactions'::regclass);
CREATE TEMP TABLE toha_policies_before ON COMMIT DROP AS
SELECT * FROM pg_policy WHERE polrelid IN('public.profiles'::regclass,'public.wallets'::regclass,'public.wallet_transactions'::regclass);
CREATE TEMP TABLE toha_functions_before ON COMMIT DROP AS
SELECT oid,proowner,prosecdef,proacl,proconfig,prosrc FROM pg_proc
WHERE oid IN('public.handle_new_user()'::regprocedure,'public.create_wallet_for_new_user()'::regprocedure,'public.wallet_apply(uuid,numeric,text,text)'::regprocedure);
DO $revoke$
DECLARE obj regclass; cols text;
BEGIN
 FOREACH obj IN ARRAY ARRAY['public.profiles'::regclass,'public.wallets'::regclass,'public.wallet_transactions'::regclass] LOOP
  EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE %s FROM PUBLIC,anon,authenticated RESTRICT',obj);
  SELECT string_agg(quote_ident(attname),',' ORDER BY attnum) INTO cols FROM pg_attribute WHERE attrelid=obj AND attnum>0 AND NOT attisdropped;
  EXECUTE format('REVOKE ALL PRIVILEGES (%s) ON TABLE %s FROM PUBLIC,anon,authenticated RESTRICT',cols,obj);
 END LOOP;
 GRANT SELECT ON public.profiles TO authenticated;
END $revoke$;
DO $verify$
DECLARE obj regclass; role_name text; privilege text; expected boolean; col record; f regprocedure;
BEGIN
 FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
  FOREACH obj IN ARRAY ARRAY['public.profiles'::regclass,'public.wallets'::regclass,'public.wallet_transactions'::regclass] LOOP
   expected := role_name='authenticated' AND obj='public.profiles'::regclass;
   IF has_table_privilege(role_name,obj,'SELECT') IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Unexpected effective SELECT: % %',role_name,obj; END IF;
   FOREACH privilege IN ARRAY ARRAY['INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN'] LOOP
    IF has_table_privilege(role_name,obj,privilege) THEN RAISE EXCEPTION 'Residual effective %: % %',privilege,role_name,obj; END IF;
   END LOOP;
   FOR col IN SELECT attnum FROM pg_attribute WHERE attrelid=obj AND attnum>0 AND NOT attisdropped LOOP
    IF has_column_privilege(role_name,obj,col.attnum,'SELECT') IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Residual/missing column SELECT: % %',role_name,obj; END IF;
    FOREACH privilege IN ARRAY ARRAY['INSERT','UPDATE','REFERENCES'] LOOP
     IF has_column_privilege(role_name,obj,col.attnum,privilege) THEN RAISE EXCEPTION 'Residual column %: % %',privilege,role_name,obj; END IF;
    END LOOP;
   END LOOP;
  END LOOP;
 END LOOP;
 IF EXISTS(SELECT 1 FROM toha_service_before b WHERE has_table_privilege('service_role',b.object_oid,b.privilege) IS DISTINCT FROM b.allowed) THEN RAISE EXCEPTION 'service_role effective privileges changed'; END IF;
 IF EXISTS(SELECT 1 FROM toha_service_before b WHERE b.privilege IN('SELECT','INSERT','UPDATE','DELETE') AND NOT b.allowed) THEN RAISE EXCEPTION 'service_role baseline lacks required CRUD'; END IF;
 IF EXISTS((SELECT * FROM toha_policies_before EXCEPT SELECT * FROM pg_policy WHERE polrelid IN('public.profiles'::regclass,'public.wallets'::regclass,'public.wallet_transactions'::regclass)) UNION ALL
 (SELECT * FROM pg_policy WHERE polrelid IN('public.profiles'::regclass,'public.wallets'::regclass,'public.wallet_transactions'::regclass) EXCEPT SELECT * FROM toha_policies_before)) THEN RAISE EXCEPTION 'RLS policies changed'; END IF;
 IF EXISTS(SELECT 1 FROM toha_functions_before b JOIN pg_proc p USING(oid) WHERE ROW(p.proowner,p.prosecdef,p.proacl,p.proconfig,p.prosrc) IS DISTINCT FROM ROW(b.proowner,b.prosecdef,b.proacl,b.proconfig,b.prosrc)) THEN RAISE EXCEPTION 'Provisioning function changed'; END IF;
 FOREACH obj IN ARRAY ARRAY['public.profiles'::regclass,'public.wallets'::regclass,'public.wallet_transactions'::regclass] LOOP
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid=obj) THEN RAISE EXCEPTION 'RLS disabled'; END IF;
  FOREACH privilege IN ARRAY ARRAY['SELECT','INSERT','UPDATE'] LOOP
   IF NOT has_table_privilege('postgres',obj,privilege) THEN RAISE EXCEPTION 'Provisioning owner access lost'; END IF;
  END LOOP;
 END LOOP;
END $verify$;
COMMIT;
