BEGIN;

-- Only committed executions create trades.
CREATE FUNCTION public.f16_leaderboard_candidates(p_after uuid, p_as_of timestamptz, p_limit integer)
RETURNS TABLE(id uuid, name text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $body$
 SELECT p.id, p.name
 FROM public.profiles AS p
 WHERE (p_after IS NULL OR p.id > p_after)
   AND p_as_of IS NOT NULL
   AND p.role = 'user' AND NOT p.suspended
   AND (p.suspended_until IS NULL OR p.suspended_until <= p_as_of)
   AND EXISTS (SELECT FROM public.trades AS t WHERE t.user_id = p.id)
   AND NOT EXISTS (SELECT FROM public.portfolio_imports AS i
                   WHERE i.user_id = p.id AND i.status = 'confirmed')
   AND NOT EXISTS (SELECT FROM public.wallet_transactions AS w WHERE w.user_id = p.id
                   AND w.idempotency_key ~ '^portfolio-import-[0-9]+-cash$')
 ORDER BY p.id
 LIMIT LEAST(GREATEST(coalesce(p_limit, 200), 1), 200)
$body$;

REVOKE ALL ON FUNCTION public.f16_leaderboard_candidates(uuid,timestamptz,integer)
 FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.f16_leaderboard_candidates(uuid,timestamptz,integer) TO service_role;

DO $verify$
BEGIN
 IF has_function_privilege('anon','public.f16_leaderboard_candidates(uuid,timestamptz,integer)','EXECUTE')
 OR has_function_privilege('authenticated','public.f16_leaderboard_candidates(uuid,timestamptz,integer)','EXECUTE')
 OR NOT has_function_privilege('service_role','public.f16_leaderboard_candidates(uuid,timestamptz,integer)','EXECUTE') THEN
   RAISE EXCEPTION 'Unexpected leaderboard candidate RPC access';
 END IF;
END
$verify$;

COMMIT;
