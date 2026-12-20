\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog;
DO $preflight$
BEGIN
 IF current_user<>'postgres'
  OR to_regprocedure('public.f17_moderate(uuid,uuid,text,text,uuid,timestamptz,text)') IS NULL
  OR to_regprocedure('public.f17_set_starting_capital(uuid,numeric,text,uuid)') IS NULL
  OR NOT has_column_privilege(current_user,'auth.users','email','SELECT')
  OR NOT has_column_privilege(current_user,'auth.users','last_sign_in_at','SELECT')
  OR NOT EXISTS (SELECT FROM storage.buckets WHERE id='profile-avatars' AND NOT public)
  OR NOT EXISTS (SELECT FROM pg_class WHERE oid='storage.objects'::regclass AND relrowsecurity) THEN
  RAISE EXCEPTION 'F17 admin backend requires the reviewed migration, Auth read grants and private avatar Storage';
 END IF;
END
$preflight$;

-- Owner-executed reads keep Auth metadata and exact finance aggregates inside the database.
CREATE FUNCTION f17_private.require_admin(p_actor uuid)
RETURNS void LANGUAGE plpgsql STABLE SET search_path = '' AS $body$
BEGIN
 IF NOT EXISTS (SELECT FROM public.profiles WHERE id=p_actor AND role='admin' AND NOT suspended
   AND (suspended_until IS NULL OR suspended_until<=statement_timestamp())) THEN
  RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='An active administrator is required';
 END IF;
END
$body$;
REVOKE ALL ON FUNCTION f17_private.require_admin(uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.f17_admin_overview(p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $body$
DECLARE
 result jsonb;
 local_now timestamp := statement_timestamp() AT TIME ZONE 'Asia/Dhaka';
 day_start timestamptz := date_trunc('day',local_now) AT TIME ZONE 'Asia/Dhaka';
 day_end timestamptz := (date_trunc('day',local_now)+interval '1 day') AT TIME ZONE 'Asia/Dhaka';
 week_start timestamptz := date_trunc('week',local_now) AT TIME ZONE 'Asia/Dhaka';
 week_end timestamptz := (date_trunc('week',local_now)+interval '1 week') AT TIME ZONE 'Asia/Dhaka';
BEGIN
 PERFORM f17_private.require_admin(p_actor);
 SELECT jsonb_build_object(
  'users',count(*),
  'admins',count(*) FILTER (WHERE role='admin'),
  'active',count(*) FILTER (WHERE NOT (suspended OR coalesce(suspended_until>statement_timestamp(),false))),
  'suspended',count(*) FILTER (WHERE suspended OR suspended_until>statement_timestamp()),
  'newThisWeek',count(*) FILTER (WHERE created_at>=week_start AND created_at<week_end),
  'tradesToday',(SELECT count(*) FROM public.trades WHERE created_at>=day_start AND created_at<day_end),
  'totalCash',(SELECT coalesce(sum(ledger_balance),0)::text FROM public.wallets)
 ) INTO result FROM public.profiles;
 RETURN result;
END
$body$;

CREATE FUNCTION public.f17_admin_users(
 p_actor uuid,p_query text,p_limit integer,p_before_created_at timestamptz,p_before_id uuid,p_target uuid
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
SET timezone = 'UTC' AS $body$
DECLARE result jsonb;
BEGIN
 PERFORM f17_private.require_admin(p_actor);
 IF p_query IS NULL OR char_length(p_query)>100 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR ((p_before_created_at IS NULL)<>(p_before_id IS NULL))
    OR (p_before_created_at IS NOT NULL AND NOT isfinite(p_before_created_at))
    OR (p_target IS NOT NULL AND (p_query<>'' OR p_before_id IS NOT NULL)) THEN
  RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid administrator user search';
 END IF;
 WITH page AS (
  SELECT p.id,p.name,p.role,p.suspended,p.suspended_until,p.comments_restricted_at,p.created_at,
   u.email,u.last_sign_in_at,w.ledger_balance
  FROM public.profiles p
  JOIN auth.users u ON u.id=p.id
  LEFT JOIN public.wallets w ON w.user_id=p.id
  WHERE (p_target IS NULL OR p.id=p_target)
    AND (p_before_id IS NULL OR (p.created_at,p.id)<(p_before_created_at,p_before_id))
    AND (p_query='' OR strpos(lower(p.name),lower(p_query))>0
                   OR strpos(lower(coalesce(u.email,'')),lower(p_query))>0)
  ORDER BY p.created_at DESC,p.id DESC
  LIMIT p_limit+1
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object(
  'id',id,'name',name,'email',email,'role',role,'createdAt',created_at,'lastSignInAt',last_sign_in_at,
  'suspended',suspended OR coalesce(suspended_until>statement_timestamp(),false),
  'accountStatus',CASE WHEN suspended THEN 'banned' WHEN suspended_until>statement_timestamp() THEN 'timedOut' ELSE 'active' END,
  'timeoutUntil',suspended_until,'commentsRestricted',comments_restricted_at IS NOT NULL,
  'commentsRestrictedAt',comments_restricted_at,'cashBalance',ledger_balance::text
 ) ORDER BY created_at DESC,id DESC),'[]'::jsonb) INTO result FROM page;
 RETURN result;
END
$body$;

CREATE FUNCTION public.f17_admin_settings(p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $body$
DECLARE
 capital numeric;
 enabled boolean;
BEGIN
 PERFORM f17_private.require_admin(p_actor);
 SELECT starting_capital INTO STRICT capital FROM public.simulator_settings WHERE id;
 enabled := has_function_privilege('service_role','public.f17_set_starting_capital(uuid,numeric,text,uuid)','EXECUTE');
 RETURN jsonb_build_object('configurable',enabled,'startingCapital',CASE WHEN enabled THEN capital END);
END
$body$;

REVOKE ALL ON FUNCTION public.f17_admin_overview(uuid),
 public.f17_admin_users(uuid,text,integer,timestamptz,uuid,uuid),public.f17_admin_settings(uuid)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.f17_admin_overview(uuid),
 public.f17_admin_users(uuid,text,integer,timestamptz,uuid,uuid),public.f17_admin_settings(uuid) TO service_role;

-- The only input is the verified database session identity. Definer access avoids profile-policy recursion.
CREATE FUNCTION public.f17_can_access_own_account()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $body$
 SELECT EXISTS (
  SELECT FROM public.profiles WHERE id=(SELECT auth.uid()) AND NOT suspended
    AND (suspended_until IS NULL OR suspended_until<=statement_timestamp())
 )
$body$;
REVOKE ALL ON FUNCTION public.f17_can_access_own_account() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.f17_can_access_own_account() TO authenticated;
CREATE POLICY f17_active_own_profile ON public.profiles AS RESTRICTIVE
 FOR SELECT TO authenticated USING ((SELECT public.f17_can_access_own_account()));
CREATE POLICY f17_active_avatar_account ON storage.objects AS RESTRICTIVE FOR ALL TO authenticated
 USING (bucket_id IS DISTINCT FROM 'profile-avatars' OR (SELECT public.f17_can_access_own_account()))
 WITH CHECK (bucket_id IS DISTINCT FROM 'profile-avatars' OR (SELECT public.f17_can_access_own_account()));
\ir access_contract.sql
DO $verify$
DECLARE
 caller text;
 routine text;
BEGIN
 FOREACH caller IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
  FOREACH routine IN ARRAY ARRAY['public.f17_admin_overview(uuid)',
   'public.f17_admin_users(uuid,text,integer,timestamptz,uuid,uuid)','public.f17_admin_settings(uuid)'] LOOP
   IF has_function_privilege(caller,routine,'EXECUTE') IS DISTINCT FROM (caller='service_role') THEN
    RAISE EXCEPTION 'Unexpected F17 read routine access for %',caller;
   END IF;
  END LOOP;
  IF has_function_privilege(caller,'public.f17_can_access_own_account()','EXECUTE')
      IS DISTINCT FROM (caller='authenticated')
   OR has_function_privilege(caller,'f17_private.require_admin(uuid)','EXECUTE') THEN
   RAISE EXCEPTION 'Unexpected F17 helper access for %',caller;
  END IF;
 END LOOP;
END
$verify$;
COMMIT;
