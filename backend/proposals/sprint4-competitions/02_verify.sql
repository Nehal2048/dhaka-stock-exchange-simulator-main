DO $verify$
DECLARE actor text; signature text;
BEGIN
 FOREACH actor IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
  IF has_table_privilege(actor,'f17_private.competitions','SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
   OR has_table_privilege(actor,'f17_private.competition_entries','SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
   OR has_table_privilege(actor,'f17_private.competition_audit','SELECT,INSERT,UPDATE,DELETE,TRUNCATE') THEN
   RAISE EXCEPTION 'Unexpected competition table access';
  END IF;
  FOREACH signature IN ARRAY ARRAY['public.f17_competition_write(uuid,text,uuid,text,text,timestamptz,timestamptz,text)',
    'public.f17_competition_read(uuid,boolean,uuid,text,integer,integer)'] LOOP
   IF has_function_privilege(actor,signature,'EXECUTE') IS DISTINCT FROM (actor='service_role') THEN
    RAISE EXCEPTION 'Unexpected competition RPC access';
   END IF;
  END LOOP;
 END LOOP;
 IF (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgenabled='O'
  AND ((tgrelid='f17_private.competitions'::regclass AND tgname='competition_frozen'
    AND tgfoid='f17_private.protect_competition_result()'::regprocedure)
   OR (tgrelid='f17_private.competition_entries'::regclass AND tgname='competition_entry_frozen'
    AND tgfoid='f17_private.protect_competition_entry()'::regprocedure)))<>2 THEN
  RAISE EXCEPTION 'Required competition freeze triggers missing';
 END IF;
END
$verify$;
