\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
SET LOCAL search_path = pg_catalog;
LOCK TABLE auth.users IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE public.profiles, public.simulator_settings, public.comments IN ACCESS EXCLUSIVE MODE;
\ir 01_preflight.sql

CREATE SCHEMA f17_private AUTHORIZATION postgres;
REVOKE ALL ON SCHEMA f17_private FROM PUBLIC, anon, authenticated, service_role;
CREATE TABLE f17_private.wallet_definition_capture (
 signature text PRIMARY KEY, definition text NOT NULL, owner_name name NOT NULL, acl aclitem[] NOT NULL
);
INSERT INTO f17_private.wallet_definition_capture
SELECT p.oid::regprocedure::text, pg_get_functiondef(p.oid), pg_get_userbyid(p.proowner), p.proacl
FROM pg_proc p WHERE p.oid IN ('public.create_wallet_for_new_user()'::regprocedure,
 'public.wallet_apply(uuid,numeric,text,text,text)'::regprocedure);

ALTER TABLE public.profiles
 ADD COLUMN suspended_until timestamptz CHECK (isfinite(suspended_until)),
 ADD COLUMN comments_restricted_at timestamptz CHECK (isfinite(comments_restricted_at));
ALTER TABLE public.simulator_settings ADD CONSTRAINT f17_starting_capital_bounds
 CHECK (starting_capital BETWEEN 1000 AND 100000000);

CREATE TABLE f17_private.admin_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 actor_id uuid NOT NULL, target_id uuid,
 action text NOT NULL CHECK (action IN ('ban','unban','timeout','restore_account',
  'restrict_comments','restore_comments','set_role','set_starting_capital')),
 reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 1 AND 500),
 previous_state jsonb NOT NULL, resulting_state jsonb NOT NULL,
 request_id uuid NOT NULL, UNIQUE (actor_id,request_id)
);
REVOKE ALL ON ALL TABLES IN SCHEMA f17_private FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA f17_private FROM PUBLIC, anon, authenticated, service_role;

-- At READ COMMITTED, each statement after acquiring this lock sees the prior writer's commit.
CREATE FUNCTION f17_private.lock_admin(p_actor uuid)
RETURNS void LANGUAGE plpgsql VOLATILE SET search_path = '' AS $body$
BEGIN
 IF current_setting('transaction_isolation') <> 'read committed' THEN
  RAISE EXCEPTION USING ERRCODE='25001', MESSAGE='Administration requires READ COMMITTED';
 END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(671702,17);
 PERFORM 1 FROM public.profiles WHERE id=p_actor AND role='admin' AND NOT suspended
   AND (suspended_until IS NULL OR suspended_until<=clock_timestamp()) FOR SHARE;
 IF NOT FOUND THEN
  RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='An active administrator is required';
 END IF;
END
$body$;

CREATE FUNCTION f17_private.moderation_state(p public.profiles)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = '' AS $body$
 SELECT jsonb_build_object('role',p.role,'suspended',p.suspended,
  'suspendedUntil',p.suspended_until,'commentsRestrictedAt',p.comments_restricted_at)
$body$;

CREATE FUNCTION public.f17_moderate(
 p_actor uuid,p_target uuid,p_action text,p_reason text,p_request_id uuid,
 p_until timestamptz DEFAULT NULL,p_role text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = ''
SET timezone = 'UTC' AS $body$
DECLARE
 previous public.profiles;
 result public.profiles;
 decision_at timestamptz;
BEGIN
 PERFORM f17_private.lock_admin(p_actor);
 IF p_target IS NULL OR p_actor=p_target THEN
  RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Administrator self-management is forbidden';
 END IF;
 SELECT * INTO STRICT previous FROM public.profiles WHERE id=p_target FOR UPDATE;
 decision_at := clock_timestamp();
 IF p_request_id IS NULL OR p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 1 AND 500
  OR p_action IS NULL OR p_action NOT IN ('ban','unban','timeout','restore_account','restrict_comments','restore_comments','set_role')
  OR (p_action<>'timeout' AND p_until IS NOT NULL)
  OR (p_action='timeout' AND (p_until IS NULL OR NOT isfinite(p_until) OR p_until<=decision_at OR previous.suspended))
  OR (p_action<>'set_role' AND p_role IS NOT NULL)
  OR (p_action='set_role' AND (p_role IS NULL OR p_role NOT IN ('user','admin'))) THEN
  RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid moderation request';
 END IF;
 UPDATE public.profiles SET
  suspended=CASE WHEN p_action='ban' THEN true WHEN p_action IN ('unban','restore_account') THEN false ELSE suspended END,
  suspended_until=CASE WHEN p_action='timeout' THEN p_until WHEN p_action IN ('ban','unban','restore_account') THEN NULL ELSE suspended_until END,
  comments_restricted_at=CASE WHEN p_action='restrict_comments' THEN decision_at WHEN p_action='restore_comments' THEN NULL ELSE comments_restricted_at END,
  role=CASE WHEN p_action='set_role' THEN p_role ELSE role END, updated_at=decision_at
 WHERE id=p_target RETURNING * INTO result;
 IF NOT EXISTS (SELECT FROM public.profiles WHERE role='admin' AND NOT suspended
  AND (suspended_until IS NULL OR suspended_until<=decision_at)) THEN
  RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='At least one active administrator must remain';
 END IF;
 INSERT INTO f17_private.admin_audit(actor_id,target_id,action,reason,previous_state,resulting_state,request_id)
 VALUES (p_actor,p_target,p_action,btrim(p_reason),f17_private.moderation_state(previous),
  f17_private.moderation_state(result),p_request_id);
 RETURN f17_private.moderation_state(result);
END
$body$;

CREATE FUNCTION public.f17_set_starting_capital(p_actor uuid,p_amount numeric,p_reason text,p_request_id uuid)
RETURNS numeric LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $body$
DECLARE previous numeric;
BEGIN
 PERFORM f17_private.lock_admin(p_actor);
 -- A queued call that entered before rollback must also see the committed write disable.
 IF NOT has_function_privilege('service_role','public.f17_set_starting_capital(uuid,numeric,text,uuid)','EXECUTE') THEN
  RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Starting-capital writes are disabled';
 END IF;
 IF p_amount IS NULL OR NOT (p_amount BETWEEN 1000 AND 100000000) OR p_amount<>trunc(p_amount,2)
  OR p_request_id IS NULL OR p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 1 AND 500 THEN
  RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid starting capital request';
 END IF;
 SELECT starting_capital INTO STRICT previous FROM public.simulator_settings WHERE id FOR UPDATE;
 UPDATE public.simulator_settings SET starting_capital=p_amount,updated_by=p_actor,updated_at=clock_timestamp() WHERE id;
 INSERT INTO f17_private.admin_audit(actor_id,action,reason,previous_state,resulting_state,request_id)
 VALUES (p_actor,'set_starting_capital',btrim(p_reason),jsonb_build_object('startingCapital',previous),
  jsonb_build_object('startingCapital',p_amount),p_request_id);
 RETURN p_amount;
END
$body$;

-- A row lock serializes these mutations with moderation of the affected profile.
CREATE FUNCTION f17_private.check_write_access(p_user uuid,p_comment boolean)
RETURNS void LANGUAGE plpgsql VOLATILE SET search_path = '' AS $body$
DECLARE account public.profiles;
BEGIN
 SELECT * INTO account FROM public.profiles WHERE id=p_user FOR SHARE;
 IF NOT FOUND OR account.suspended OR account.suspended_until>clock_timestamp()
  OR (p_comment AND account.comments_restricted_at IS NOT NULL) THEN
  RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Account is restricted from this action';
 END IF;
END
$body$;

-- Protect Auth deletion as well as explicit moderation/demotion.
CREATE FUNCTION f17_private.protect_admin_delete()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $body$
DECLARE at_time timestamptz;
BEGIN
 IF OLD.role<>'admin' THEN RETURN OLD; END IF;
 IF current_setting('transaction_isolation')<>'read committed' THEN
  RAISE EXCEPTION USING ERRCODE='25001', MESSAGE='Administrator deletion requires READ COMMITTED';
 END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(671702,17);
 at_time := clock_timestamp();
 IF NOT EXISTS (SELECT FROM public.profiles WHERE id<>OLD.id AND role='admin' AND NOT suspended
   AND (suspended_until IS NULL OR suspended_until<=at_time)) THEN
  RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='At least one active administrator must remain';
 END IF;
 RETURN OLD;
END
$body$;
CREATE TRIGGER f17_admin_delete_access BEFORE DELETE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION f17_private.protect_admin_delete();

CREATE FUNCTION f17_private.protect_comment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $body$
BEGIN
 IF TG_OP='UPDATE' AND NEW.user_id IS DISTINCT FROM OLD.user_id THEN
  RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Comment ownership is immutable';
 END IF;
 PERFORM f17_private.check_write_access(NEW.user_id,true);
 RETURN NEW;
END
$body$;
CREATE TRIGGER f17_comment_write_access BEFORE INSERT OR UPDATE ON public.comments
FOR EACH ROW EXECUTE FUNCTION f17_private.protect_comment();

CREATE FUNCTION f17_private.protect_cash_entry()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $body$
BEGIN
 IF NEW.type<>'initial_capital' THEN
  PERFORM f17_private.check_write_access(NEW.user_id,false);
 END IF;
 RETURN NEW;
END
$body$;
CREATE TRIGGER f17_cash_write_access BEFORE INSERT ON public.wallet_transactions
FOR EACH ROW EXECUTE FUNCTION f17_private.protect_cash_entry();

CREATE FUNCTION f17_private.allocate_signup_capital(p_user uuid)
RETURNS void LANGUAGE plpgsql VOLATILE SET search_path = '' AS $body$
DECLARE
 seed numeric;
 wallet public.wallets;
 existing public.wallet_transactions;
BEGIN
 SELECT starting_capital INTO STRICT seed FROM public.simulator_settings WHERE id FOR SHARE;
 SELECT * INTO STRICT wallet FROM public.wallets WHERE user_id=p_user FOR UPDATE;
 SELECT * INTO existing FROM public.wallet_transactions WHERE user_id=p_user AND idempotency_key='signup-initial:v1';
 IF FOUND THEN
  IF existing.type='initial_capital' AND existing.amount>0 AND existing.balance_after=existing.amount
   AND existing.note IS NOT DISTINCT FROM 'Starting virtual capital' THEN
   RETURN;
  END IF;
  RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='Signup entry does not match the allocation contract';
 END IF;
 IF wallet.ledger_balance<>0 OR wallet.available_balance<>0 OR wallet.reserved_balance<>0
  OR EXISTS (SELECT FROM public.wallet_transactions WHERE user_id=p_user) THEN
  RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='Initial capital requires a new empty wallet';
 END IF;
 UPDATE public.wallets SET ledger_balance=seed,available_balance=seed,updated_at=clock_timestamp() WHERE user_id=p_user;
 INSERT INTO public.wallet_transactions(user_id,type,amount,balance_after,note,idempotency_key)
 VALUES (p_user,'initial_capital',seed,seed,'Starting virtual capital','signup-initial:v1');
END
$body$;

CREATE OR REPLACE FUNCTION public.create_wallet_for_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $body$
BEGIN
 IF TG_TABLE_SCHEMA<>'auth' OR TG_TABLE_NAME<>'users' OR TG_OP<>'INSERT' OR TG_WHEN<>'AFTER' THEN
  RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Wallet provisioning requires Auth signup';
 END IF;
 INSERT INTO public.wallets(user_id) VALUES (NEW.id) ON CONFLICT (user_id) DO NOTHING;
 PERFORM f17_private.allocate_signup_capital(NEW.id);
 RETURN NEW;
END
$body$;
\ir wallet_apply.keyed.sql

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA f17_private FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.f17_moderate(uuid,uuid,text,text,uuid,timestamptz,text),
 public.f17_set_starting_capital(uuid,numeric,text,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.f17_moderate(uuid,uuid,text,text,uuid,timestamptz,text),
 public.f17_set_starting_capital(uuid,numeric,text,uuid) TO service_role;
REVOKE INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER ON public.profiles FROM PUBLIC,anon,authenticated,service_role;
REVOKE INSERT (role,suspended,suspended_until,comments_restricted_at), UPDATE (role,suspended,suspended_until,comments_restricted_at)
 ON public.profiles FROM PUBLIC,anon,authenticated,service_role;
GRANT UPDATE (name,phone,first_name,last_name,avatar_path,updated_at,location) ON public.profiles TO service_role;
REVOKE INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER ON public.simulator_settings FROM PUBLIC,anon,authenticated,service_role;
REVOKE INSERT (id,starting_capital,updated_by,updated_at), UPDATE (id,starting_capital,updated_by,updated_at)
 ON public.simulator_settings FROM PUBLIC,anon,authenticated,service_role;
REVOKE TRUNCATE,TRIGGER ON public.comments,public.wallets,public.wallet_transactions,public.trades FROM PUBLIC,anon,authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user(),public.create_wallet_for_new_user() FROM PUBLIC,anon,authenticated,service_role;
REVOKE INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER ON public.wallets,public.wallet_transactions
 FROM PUBLIC,anon,authenticated,service_role;
REVOKE INSERT,UPDATE,DELETE ON public.comments FROM PUBLIC,anon,authenticated;
REVOKE INSERT (id,user_id,symbol,body,created_at,updated_at), UPDATE (id,user_id,symbol,body,created_at,updated_at)
 ON public.comments FROM PUBLIC,anon,authenticated;
DO $sequences$
DECLARE item record;
BEGIN
 FOR item IN SELECT s.oid::regclass AS sequence_name,d.refobjid AS table_id
   FROM pg_class s JOIN pg_depend d ON d.classid='pg_class'::regclass AND d.objid=s.oid
   WHERE s.relkind='S' AND d.deptype IN ('a','i')
    AND d.refobjid IN ('public.comments'::regclass,'public.trades'::regclass,'public.wallet_transactions'::regclass)
 LOOP
  EXECUTE format('REVOKE ALL ON SEQUENCE %s FROM PUBLIC,anon,authenticated',item.sequence_name);
  IF item.table_id='public.wallet_transactions'::regclass THEN
   EXECUTE format('REVOKE ALL ON SEQUENCE %s FROM service_role',item.sequence_name);
  END IF;
 END LOOP;
END
$sequences$;
\ir 04_verify.sql
COMMIT;
