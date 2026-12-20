\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
SET LOCAL search_path=pg_catalog;
CREATE TABLE f17_private.competitions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL CHECK(char_length(btrim(name)) BETWEEN 1 AND 100),
 rules text NOT NULL CHECK(char_length(btrim(rules)) BETWEEN 1 AND 2000),
 starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL,
 status text NOT NULL DEFAULT 'upcoming' CHECK(status IN ('upcoming','active','completed','cancelled')),
 started_at timestamptz, finished_at timestamptz, cancelled_at timestamptz,
 CHECK(isfinite(starts_at) AND isfinite(ends_at) AND ends_at>starts_at),
 CHECK(started_at IS NULL OR started_at>=starts_at),
 CHECK(finished_at IS NULL OR (started_at IS NOT NULL AND finished_at>started_at AND finished_at>=ends_at)),
 CHECK((status='completed')=(finished_at IS NOT NULL)),
 CHECK((status='cancelled')=(cancelled_at IS NOT NULL)),
 CHECK(status NOT IN ('active','completed') OR started_at IS NOT NULL),
 CHECK(status<>'upcoming' OR started_at IS NULL)
);
CREATE INDEX competitions_schedule ON f17_private.competitions(starts_at DESC,id DESC);
CREATE TABLE f17_private.competition_entries (
 competition_id uuid NOT NULL REFERENCES f17_private.competitions(id),
 user_id uuid NOT NULL,
 joined_at timestamptz NOT NULL DEFAULT clock_timestamp(), withdrawn_at timestamptz,
 baseline numeric, baseline_ledger_id bigint, baseline_at timestamptz, eligible_at_start boolean,
 final_equity numeric, final_return numeric, final_rank integer, final_name text, final_status text,
 PRIMARY KEY(competition_id,user_id),
 CHECK ((baseline_at IS NULL)=(baseline_ledger_id IS NULL)),
 CHECK (baseline_at IS NOT NULL OR baseline IS NULL),
 CHECK (final_rank IS NULL OR (final_rank>0 AND final_return IS NOT NULL AND final_equity IS NOT NULL)),
 CHECK (final_status IS NULL OR final_status IN ('ranked','ineligible','unavailable'))
);
CREATE TABLE f17_private.competition_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 competition_id uuid NOT NULL REFERENCES f17_private.competitions(id),
 actor_id uuid NOT NULL, action text NOT NULL CHECK(action IN ('create','edit','start','end','cancel')),
 reason text CHECK(char_length(btrim(reason)) BETWEEN 1 AND 500),
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX competition_audit_events ON f17_private.competition_audit(competition_id,id DESC);

CREATE FUNCTION f17_private.protect_competition_result()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $body$
BEGIN
 IF OLD.status IN ('completed','cancelled') THEN
  RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='Competition is frozen';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END
$body$;
CREATE TRIGGER competition_frozen BEFORE UPDATE OR DELETE ON f17_private.competitions
FOR EACH ROW EXECUTE FUNCTION f17_private.protect_competition_result();

CREATE FUNCTION f17_private.protect_competition_entry()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $body$
BEGIN
 IF EXISTS (SELECT FROM f17_private.competitions WHERE id=OLD.competition_id AND status IN ('completed','cancelled'))
  OR (TG_OP='UPDATE' AND OLD.baseline_at IS NOT NULL
      AND ROW(OLD.baseline,OLD.baseline_at,OLD.baseline_ledger_id,OLD.eligible_at_start)
           IS DISTINCT FROM ROW(NEW.baseline,NEW.baseline_at,NEW.baseline_ledger_id,NEW.eligible_at_start)) THEN
  RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='Competition valuation is frozen';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END
$body$;
CREATE TRIGGER competition_entry_frozen BEFORE UPDATE OR DELETE ON f17_private.competition_entries
FOR EACH ROW EXECUTE FUNCTION f17_private.protect_competition_entry();

CREATE FUNCTION f17_private.competition_eligible(p_user uuid,p_at timestamptz)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $body$
 SELECT EXISTS (SELECT FROM public.profiles WHERE id=p_user AND role='user' AND NOT suspended
              AND (suspended_until IS NULL OR suspended_until<=p_at))
   AND NOT EXISTS (SELECT FROM public.portfolio_imports WHERE user_id=p_user AND status='confirmed')
   AND NOT EXISTS (SELECT FROM public.wallet_transactions WHERE user_id=p_user
                   AND idempotency_key ~ '^portfolio-import-[0-9]+-cash$')
$body$;

-- Same equity inputs as Portfolio. No dependency on lifetime realized P/L.
CREATE FUNCTION f17_private.competition_equity(p_user uuid)
RETURNS numeric LANGUAGE sql STABLE SET search_path='' AS $body$
 SELECT w.ledger_balance+coalesce((
  SELECT sum(round(h.quantity*coalesce(q.ltp,h.average_cost),2)) FROM public.holdings h
  LEFT JOIN LATERAL (SELECT d.ltp FROM public.daily_quotes d WHERE d.symbol=h.symbol
                     ORDER BY d.session_date DESC LIMIT 1) q ON true
  WHERE h.user_id=p_user
 ),0) FROM public.wallets w WHERE w.user_id=p_user
$body$;

CREATE FUNCTION f17_private.competition_dietz(
 bv numeric,ev numeric,net numeric,weighted numeric
) RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path='' AS $body$
 SELECT CASE WHEN bv>0 AND ev>=0 AND bv+weighted>0
  AND bv NOT IN ('NaN','Infinity','-Infinity') AND ev NOT IN ('NaN','Infinity','-Infinity')
  AND net NOT IN ('NaN','Infinity','-Infinity') AND weighted NOT IN ('NaN','Infinity','-Infinity')
  THEN round(100*(ev-bv-net)/(bv+weighted),8) END
$body$;

CREATE FUNCTION f17_private.competition_scores(p_id uuid,p_start timestamptz,p_now timestamptz)
RETURNS TABLE(user_id uuid,name text,equity numeric,score numeric,standing bigint,entry_status text)
LANGUAGE sql STABLE SET search_path='' AS $body$
 WITH valuation AS MATERIALIZED (
  SELECT e.user_id,coalesce(p.name,'Former participant') AS name,e.baseline,
    f17_private.competition_equity(e.user_id) AS equity,
    f17_private.competition_eligible(e.user_id,p_now) AS eligible,
    f.net,f.weighted
  FROM f17_private.competition_entries e LEFT JOIN public.profiles p ON p.id=e.user_id
  LEFT JOIN LATERAL (
   SELECT coalesce(sum(w.amount),0) AS net,
    coalesce(sum(w.amount*greatest(0,least(1,
      extract(epoch FROM (p_now-w.created_at))/nullif(extract(epoch FROM (p_now-p_start)),0)
    ))),0) AS weighted
   FROM public.wallet_transactions w WHERE w.user_id=e.user_id AND w.id>e.baseline_ledger_id
     AND w.type IN ('deposit','withdrawal')
  ) f ON true
  WHERE e.competition_id=p_id AND e.withdrawn_at IS NULL
 ), scored AS (
  SELECT *,CASE WHEN eligible AND p_now>p_start
    THEN f17_private.competition_dietz(baseline,equity,net,weighted) END AS score FROM valuation
 )
 SELECT user_id,name,equity,score,CASE WHEN score IS NOT NULL
  THEN rank() OVER (ORDER BY score DESC NULLS LAST) END,
  CASE WHEN NOT eligible THEN 'ineligible' WHEN score IS NULL THEN 'unavailable' ELSE 'ranked' END
 FROM scored
$body$;

CREATE FUNCTION public.f17_competition_write(
 p_actor uuid,p_action text,p_id uuid,p_name text,p_rules text,
 p_starts_at timestamptz,p_ends_at timestamptz,p_reason text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $body$
DECLARE item f17_private.competitions; boundary timestamptz;
BEGIN
 IF current_setting('transaction_isolation')<>'read committed' THEN
  RAISE EXCEPTION USING ERRCODE='25001',MESSAGE='Competition writes require READ COMMITTED';
 END IF;
 IF p_action IS NULL OR p_action NOT IN ('join','leave','create','edit','start','end','cancel') THEN
  RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Invalid competition operation';
 END IF;
 IF p_action NOT IN ('join','leave') THEN PERFORM f17_private.lock_admin(p_actor); END IF;
 IF p_action<>'create' THEN
  SELECT * INTO STRICT item FROM f17_private.competitions WHERE id=p_id FOR UPDATE;
 END IF;
 boundary := clock_timestamp();
 IF p_action IN ('create','edit') THEN
  IF p_name IS NULL OR char_length(btrim(p_name)) NOT BETWEEN 1 AND 100
   OR p_rules IS NULL OR char_length(btrim(p_rules)) NOT BETWEEN 1 AND 2000
   OR p_starts_at IS NULL OR p_ends_at IS NULL OR NOT isfinite(p_starts_at) OR NOT isfinite(p_ends_at)
   OR p_starts_at<=boundary OR p_ends_at<=p_starts_at THEN
   RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Invalid competition details';
  END IF;
  IF p_action='create' THEN
   INSERT INTO f17_private.competitions(name,rules,starts_at,ends_at)
   VALUES(btrim(p_name),btrim(p_rules),p_starts_at,p_ends_at) RETURNING id INTO p_id;
  ELSE
   IF item.status<>'upcoming' OR boundary>=item.starts_at THEN
    RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='Competition editing is closed';
   END IF;
   UPDATE f17_private.competitions SET name=btrim(p_name),rules=btrim(p_rules),
    starts_at=p_starts_at,ends_at=p_ends_at WHERE id=p_id;
  END IF;
 ELSIF p_action IN ('join','leave') THEN
  IF item.status<>'upcoming' OR boundary>=item.starts_at THEN
   RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='Registration is closed';
  END IF;
  PERFORM f17_private.check_write_access(p_actor,false);
  IF p_action='join' THEN
   IF NOT f17_private.competition_eligible(p_actor,clock_timestamp()) THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Participant is ineligible';
   END IF;
   IF (SELECT count(*) FROM f17_private.competition_entries WHERE competition_id=p_id AND withdrawn_at IS NULL)>=100 THEN
    RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='Competition roster is full';
   END IF;
   INSERT INTO f17_private.competition_entries(competition_id,user_id) VALUES(p_id,p_actor)
   ON CONFLICT(competition_id,user_id) DO UPDATE SET withdrawn_at=NULL,joined_at=clock_timestamp()
    WHERE competition_entries.withdrawn_at IS NOT NULL;
   IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='23505',MESSAGE='Already registered'; END IF;
  ELSE
   UPDATE f17_private.competition_entries SET withdrawn_at=clock_timestamp()
   WHERE competition_id=p_id AND user_id=p_actor AND withdrawn_at IS NULL;
   IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='No active registration'; END IF;
  END IF;
  RETURN p_id;
 ELSIF p_action='cancel' THEN
  IF item.status NOT IN ('upcoming','active') THEN
   RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='Competition cannot be cancelled';
  END IF;
  IF p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 1 AND 500 THEN
   RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Cancellation reason required';
  END IF;
  UPDATE f17_private.competitions SET status='cancelled',cancelled_at=boundary WHERE id=p_id;
 ELSE
  IF (p_action='start' AND (item.status<>'upcoming' OR boundary<item.starts_at OR boundary>=item.ends_at))
   OR (p_action='end' AND (item.status<>'active' OR boundary<item.ends_at)) THEN
   RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='Competition transition is unavailable';
  END IF;
  -- Capture both holdings and cash at one quiet boundary. A conflicting writer can
  -- cause a lock timeout/deadlock; the entire transition then rolls back.
  LOCK TABLE public.wallets,public.holdings,public.wallet_transactions,public.daily_quotes,
   public.portfolio_imports,public.profiles IN SHARE MODE;
  boundary := clock_timestamp();
  IF p_action='start' THEN
   IF boundary>=item.ends_at THEN RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='Start window has passed'; END IF;
   UPDATE f17_private.competition_entries e SET baseline=f17_private.competition_equity(e.user_id),
    baseline_at=boundary,eligible_at_start=f17_private.competition_eligible(e.user_id,boundary),baseline_ledger_id=coalesce((SELECT max(w.id) FROM public.wallet_transactions w WHERE w.user_id=e.user_id),0)
   WHERE e.competition_id=p_id AND e.withdrawn_at IS NULL;
   UPDATE f17_private.competitions SET status='active',started_at=boundary WHERE id=p_id;
  ELSE
   UPDATE f17_private.competition_entries e SET final_equity=s.equity, final_return=s.score,
    final_rank=s.standing::integer, final_name=s.name, final_status=s.entry_status
   FROM f17_private.competition_scores(p_id,item.started_at,boundary) s
   WHERE e.competition_id=p_id AND e.user_id=s.user_id;
   UPDATE f17_private.competitions SET status='completed',finished_at=boundary WHERE id=p_id;
  END IF;
 END IF;
 INSERT INTO f17_private.competition_audit(competition_id,actor_id,action,reason)
 VALUES(p_id,p_actor,p_action,CASE WHEN p_action='cancel' THEN btrim(p_reason) END);
 RETURN p_id;
END
$body$;

CREATE FUNCTION public.f17_competition_read(
 p_actor uuid,p_admin boolean,p_id uuid,p_status text,p_limit integer,p_offset integer
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
SET timezone='UTC' AS $body$
DECLARE item f17_private.competitions; result jsonb; ranks jsonb; roster jsonb;
 at_time timestamptz:=statement_timestamp();
BEGIN
 IF p_admin THEN PERFORM f17_private.require_admin(p_actor);
 ELSIF NOT EXISTS (SELECT FROM public.profiles WHERE id=p_actor AND NOT suspended
     AND (suspended_until IS NULL OR suspended_until<=at_time)) THEN
  RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Account is restricted';
 END IF;
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 10000
   OR (p_status IS NOT NULL AND p_status NOT IN ('upcoming','active','completed','cancelled')) THEN
  RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Invalid competition page';
 END IF;
 IF p_id IS NULL THEN
  SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY c.starts_at DESC,c.id DESC),'[]'::jsonb) INTO result
  FROM (SELECT * FROM f17_private.competitions WHERE p_status IS NULL OR status=p_status
   ORDER BY starts_at DESC,id DESC LIMIT p_limit+1 OFFSET p_offset) c;
  RETURN result;
 END IF;
 SELECT * INTO STRICT item FROM f17_private.competitions WHERE id=p_id;
 IF item.status='active' THEN
  SELECT jsonb_agg(jsonb_build_object('name',name,'rank',standing,'returnPct',score::text,
   'status',entry_status,'isMe',user_id=p_actor) ORDER BY standing NULLS LAST,user_id) INTO ranks
  FROM f17_private.competition_scores(p_id,item.started_at,at_time)
  WHERE standing IS NOT NULL OR user_id=p_actor;
 ELSIF item.status='completed' THEN
  SELECT jsonb_agg(jsonb_build_object('name',final_name,'rank',final_rank,'returnPct',final_return::text,
   'status',final_status,'isMe',user_id=p_actor) ORDER BY final_rank NULLS LAST,user_id) INTO ranks
  FROM f17_private.competition_entries WHERE competition_id=p_id AND (final_rank IS NOT NULL OR
   (user_id=p_actor AND final_status IS NOT NULL));
 END IF;
 IF p_admin THEN
  SELECT jsonb_agg(jsonb_build_object('id',e.user_id,'name',coalesce(e.final_name,p.name,'Former participant'),
   'eligible',CASE WHEN item.status='completed' THEN e.final_status IS DISTINCT FROM 'ineligible'
    ELSE f17_private.competition_eligible(e.user_id,at_time) END,
   'baseline',e.baseline::text,'baselineAt',e.baseline_at,'eligibleAtStart',e.eligible_at_start,'finalStatus',e.final_status)
   ORDER BY e.joined_at,e.user_id) INTO roster
  FROM f17_private.competition_entries e LEFT JOIN public.profiles p ON p.id=e.user_id
  WHERE e.competition_id=p_id AND e.withdrawn_at IS NULL;
 END IF;
 RETURN jsonb_build_object('competition',to_jsonb(item),'rankings',coalesce(ranks,'[]'::jsonb),
  'participants',roster,'audit',CASE WHEN p_admin THEN (
   SELECT coalesce(jsonb_agg(to_jsonb(event) ORDER BY event.id DESC),'[]'::jsonb)
   FROM (SELECT id,actor_id,action,reason,occurred_at FROM f17_private.competition_audit
         WHERE competition_id=p_id ORDER BY id DESC LIMIT 25) event
  ) END,'valuedAt',CASE WHEN item.status='completed' THEN item.finished_at
                                    WHEN item.status='active' THEN at_time END,
  'eligible',f17_private.competition_eligible(p_actor,at_time),
  'registrationOpen',item.status='upcoming' AND at_time<item.starts_at,
  'joined',EXISTS(SELECT FROM f17_private.competition_entries WHERE competition_id=p_id
                  AND user_id=p_actor AND withdrawn_at IS NULL));
END
$body$;

REVOKE ALL ON f17_private.competitions,f17_private.competition_entries,f17_private.competition_audit FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON SEQUENCE f17_private.competition_audit_id_seq FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION f17_private.protect_competition_result(),f17_private.protect_competition_entry(),
 f17_private.competition_eligible(uuid,timestamptz),f17_private.competition_equity(uuid),
 f17_private.competition_dietz(numeric,numeric,numeric,numeric),f17_private.competition_scores(uuid,timestamptz,timestamptz)
 FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.f17_competition_write(uuid,text,uuid,text,text,timestamptz,timestamptz,text),
 public.f17_competition_read(uuid,boolean,uuid,text,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.f17_competition_write(uuid,text,uuid,text,text,timestamptz,timestamptz,text),
 public.f17_competition_read(uuid,boolean,uuid,text,integer,integer) TO service_role;
\ir 02_verify.sql
COMMIT;
