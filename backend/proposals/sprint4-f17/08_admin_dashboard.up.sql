-- Separate F17 dashboard extension. Apply after 07 with the reviewed database owner.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog;
DROP FUNCTION public.f17_admin_users(uuid,text,integer,timestamptz,uuid,uuid);
CREATE OR REPLACE FUNCTION public.f17_admin_overview(p_actor uuid)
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
  'banned',count(*) FILTER (WHERE suspended),
  'timedOut',count(*) FILTER (WHERE NOT suspended AND suspended_until>statement_timestamp()),
  'commentRestricted',count(*) FILTER (WHERE comments_restricted_at IS NOT NULL),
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
 p_actor uuid,p_query text,p_limit integer,p_before_created_at timestamptz,p_before_id uuid,p_target uuid,p_status text
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
SET timezone = 'UTC' AS $body$
DECLARE result jsonb;
BEGIN
 PERFORM f17_private.require_admin(p_actor);
 IF (p_status IS NOT NULL AND p_status NOT IN ('active','banned','timedOut')) OR p_query IS NULL OR char_length(p_query)>100 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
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
    AND (p_status IS NULL OR p_status=(CASE WHEN p.suspended THEN 'banned'
      WHEN p.suspended_until>statement_timestamp() THEN 'timedOut' ELSE 'active' END))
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


CREATE FUNCTION public.f17_admin_audit(p_actor uuid,p_limit integer,p_before_id bigint)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
SET timezone = 'UTC' AS $body$
DECLARE result jsonb;
BEGIN
 PERFORM f17_private.require_admin(p_actor);
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 OR p_before_id<=0 THEN
  RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid administrator audit page';
 END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object(
  'id',a.id::text,'occurredAt',a.occurred_at,'actorId',a.actor_id,
  'targetId',a.target_id,'action',a.action,'reason',a.reason,'requestId',a.request_id
 ) ORDER BY a.id DESC),'[]'::jsonb) INTO result
 FROM (SELECT id,occurred_at,actor_id,target_id,action,reason,request_id
       FROM f17_private.admin_audit WHERE p_before_id IS NULL OR id<p_before_id
       ORDER BY id DESC LIMIT p_limit+1) a;
 RETURN result;
END
$body$;

-- Serialize the timeout-only precondition with the original moderation routine.
CREATE FUNCTION public.f17_remove_timeout(p_actor uuid,p_target uuid,p_reason text,p_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $body$
DECLARE account public.profiles;
BEGIN
 PERFORM f17_private.lock_admin(p_actor);
 IF p_actor=p_target THEN RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Self-management denied'; END IF;
 SELECT * INTO STRICT account FROM public.profiles WHERE id=p_target FOR UPDATE;
 IF account.suspended OR account.suspended_until IS NULL OR account.suspended_until<=clock_timestamp() THEN
  RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='Only an active timeout can be removed';
 END IF;
 RETURN public.f17_moderate(p_actor,p_target,'restore_account',p_reason,p_request_id,NULL,NULL);
END
$body$;

REVOKE ALL ON FUNCTION public.f17_admin_users(uuid,text,integer,timestamptz,uuid,uuid,text),
 public.f17_admin_audit(uuid,integer,bigint),public.f17_remove_timeout(uuid,uuid,text,uuid)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.f17_admin_users(uuid,text,integer,timestamptz,uuid,uuid,text),
 public.f17_admin_audit(uuid,integer,bigint),public.f17_remove_timeout(uuid,uuid,text,uuid) TO service_role;
DO $verify$
DECLARE caller text; routine text;
BEGIN
 FOREACH caller IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
  FOREACH routine IN ARRAY ARRAY['public.f17_admin_users(uuid,text,integer,timestamptz,uuid,uuid,text)',
   'public.f17_admin_audit(uuid,integer,bigint)','public.f17_remove_timeout(uuid,uuid,text,uuid)'] LOOP
   IF has_function_privilege(caller,routine,'EXECUTE') IS DISTINCT FROM (caller='service_role') THEN
    RAISE EXCEPTION 'Unexpected F17 dashboard execution grant';
   END IF;
  END LOOP;
 END LOOP;
END
$verify$;
COMMIT;
