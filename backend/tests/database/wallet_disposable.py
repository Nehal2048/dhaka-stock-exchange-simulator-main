"""Prepared disposable-only DB tests. NO Docker/DB calls without --run-disposable.
Do not run that flag while Docker-dependent work is paused by the user.
Never accepts a URL, DSN, existing container, shared database or .env file.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import subprocess
import time
import uuid

ROOT=Path(__file__).resolve().parents[2]
PROPOSALS=ROOT/'proposals/owner-review'
FILES=['01_permissions.capture-rollback.sql','01_permissions.up.sql',
       '02_avatar_policies.up.sql','03_wallet_idempotency_and_signup.up.sql',
       '03_wallet_idempotency_and_signup.down.sql']

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--run-disposable',action='store_true')
    parser.add_argument('--plan',action='store_true')
    args=parser.parse_args()
    for name in FILES:
        if not (PROPOSALS/name).is_file(): raise RuntimeError('Missing review file: '+name)
    if not args.run_disposable:
        print('PLAN ONLY: no Docker, database, migrations or network commands executed.')
        print('Prepared tests: permission rollback; owned avatar policies; signup; replay; mismatches; duplicate/concurrent keys; insufficient funds; rollback; ledger reconciliation.')
        return
    name='dse-toha-test-'+uuid.uuid4().hex[:12]
    label='com.dse.toha-disposable'
    def docker(*parts,**kwargs):
        return subprocess.run(['docker',*parts],text=True,capture_output=True,check=True,**kwargs)
    def sql(text,success=True):
        proc=subprocess.run(['docker','exec','-i',name,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'],input=text,text=True,capture_output=True)
        if success and proc.returncode: raise AssertionError(proc.stderr)
        if not success and proc.returncode==0: raise AssertionError('Expected rejection: '+text[:80])
        return proc.stdout.strip() if success else proc.stderr
    def apply(file): return sql((PROPOSALS/file).read_text())
    def scalar(text): return sql(text+';')
    def user():
        uid=str(uuid.uuid4())
        sql("INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES('%s','fixture@example.invalid','{\"name\":\"Fixture\"}');"%uid)
        return uid
    def call(uid,amount,kind,key,note=None,success=True):
        # All values are harness-owned fixture literals, never user credentials.
        quote=lambda v: 'NULL' if v is None else "'"+str(v).replace("'","''")+"'"
        query="SET ROLE service_role; SELECT public.wallet_apply(%s,%s,%s,%s,%s);"%(quote(uid),quote(amount),quote(kind),quote(note),quote(key))
        result=sql(query,success)
        return json.loads(result) if success else result
    def balance(uid): return scalar("SELECT ledger_balance::text FROM public.wallets WHERE user_id='%s'"%uid)
    created=False
    try:
        docker('run','--detach','--rm','--network','none','--tmpfs','/var/lib/postgresql/data:rw','--label',label+'=true','--name',name,'-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17')
        created=True
        details=json.loads(docker('inspect',name).stdout)[0]
        assert details['HostConfig']['NetworkMode']=='none'
        assert not details['HostConfig'].get('PortBindings')
        assert all(m['Type']=='tmpfs' for m in details['Mounts']), 'Persistent mount is forbidden'
        print('PASS: container isolation (network none, no published ports, tmpfs only)',flush=True)
        for _ in range(120):
            ready=subprocess.run(['docker','exec',name,'pg_isready','-U','postgres'],capture_output=True)
            startup=docker('logs',name)
            initialized='PostgreSQL init process complete; ready for start up.' in (startup.stdout+startup.stderr)
            if ready.returncode==0 and initialized: break
            time.sleep(.25)
        else: raise RuntimeError('Disposable PostgreSQL did not become ready')
        sql((ROOT/'tests/database/fixture.sql').read_text())
        sql((ROOT/'tests/database/exported-functions.sql').read_text())
        # A pre-existing legacy account must not be recredited by the migration.
        print('PASS: fixture setup and legacy provisioning',flush=True)
        legacy=user(); legacy_balance=balance(legacy)
        acl_query="SELECT jsonb_agg(to_jsonb(q) ORDER BY q.kind,q.object_name,q.column_name,q.grantee,q.privilege_type) FROM (SELECT 'table' AS kind,c.relname AS object_name,'' AS column_name,a.grantor,a.grantee,a.privilege_type,a.is_grantable FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a WHERE c.oid IN('public.profiles'::regclass,'public.wallets'::regclass,'public.wallet_transactions'::regclass) UNION ALL SELECT 'column',c.relname,col.attname,a.grantor,a.grantee,a.privilege_type,a.is_grantable FROM pg_class c JOIN pg_attribute col ON col.attrelid=c.oid AND col.attnum>0 AND NOT col.attisdropped CROSS JOIN LATERAL aclexplode(col.attacl) a WHERE c.oid IN('public.profiles'::regclass,'public.wallets'::regclass,'public.wallet_transactions'::regclass)) q"
        baseline_acl=scalar(acl_query)
        # Reject unsafe effective privileges and prove the entire failed migration
        # rolls back (not merely that it reports an error).
        sql('CREATE ROLE fixture_inherited; GRANT fixture_inherited TO authenticated;')
        for privilege in ['SELECT','MAINTAIN']:
            sql('GRANT '+privilege+' ON public.wallets TO fixture_inherited;')
            before_acl=scalar(acl_query)
            sql((PROPOSALS/'01_permissions.up.sql').read_text(),False)
            assert scalar(acl_query)==before_acl
            sql('REVOKE '+privilege+' ON public.wallets FROM fixture_inherited;')
            print('PASS: inherited '+privilege+' aborts and rolls back all ACL changes',flush=True)
        sql('REVOKE fixture_inherited FROM authenticated; DROP ROLE fixture_inherited;')
        sql('REVOKE INSERT ON public.wallets FROM service_role;')
        before_acl=scalar(acl_query)
        sql((PROPOSALS/'01_permissions.up.sql').read_text(),False)
        assert scalar(acl_query)==before_acl
        sql('GRANT INSERT ON public.wallets TO service_role;')
        print('PASS: missing service-role CRUD aborts and rolls back all ACL changes',flush=True)
        sql('ALTER FUNCTION public.handle_new_user() SECURITY INVOKER;')
        sql((PROPOSALS/'01_permissions.up.sql').read_text(),False)
        assert scalar(acl_query)==baseline_acl
        sql('ALTER FUNCTION public.handle_new_user() SECURITY DEFINER;')
        print('PASS: unsafe provisioning function rejected before permission changes',flush=True)
        captured=apply('01_permissions.capture-rollback.sql')
        restore, ready, readiness = captured.rsplit('|',2)
        assert ready=='t', readiness
        assert restore.startswith('BEGIN;') and restore.endswith('COMMIT;')
        apply('01_permissions.up.sql')
        assert scalar("SELECT has_table_privilege('anon','public.wallets','TRUNCATE')")=='f'
        assert scalar("SELECT has_column_privilege('authenticated','public.profiles','role','UPDATE')")=='f'
        print('PASS: permission up assertions (including MAINTAIN, SELECT, service role and functions)',flush=True)
        sql(restore)
        assert scalar(acl_query)==baseline_acl
        print('PASS: exact normalized table/column ACL rollback (grantors/options included)',flush=True)
        assert scalar("SELECT has_table_privilege('anon','public.wallets','TRUNCATE')")=='t'
        print('PASS: permission rollback',flush=True)
        apply('01_permissions.up.sql')
        apply('02_avatar_policies.up.sql')
        apply('03_wallet_idempotency_and_signup.up.sql')
        print('PASS: wallet migration application',flush=True)
        assert balance(legacy)==legacy_balance
        uid=user(); other=user()
        assert balance(uid)=='100000.00'
        assert scalar("SELECT count(*) FROM public.wallet_transactions WHERE user_id='%s' AND type='initial_capital'"%uid)=='1'
        # Unique initial index independently protects privileged duplicate inserts.
        sql("INSERT INTO public.wallet_transactions(user_id,type,amount,balance_after) VALUES('%s','initial_capital',1,100001);"%uid,False)
        assert scalar("SELECT has_function_privilege('authenticated','public.wallet_apply(uuid,numeric,text,text,text)','EXECUTE')")=='f'
        sql("SET ROLE authenticated; SELECT public.wallet_apply('%s',1,'deposit',NULL,'denied-key');"%uid,False)
        assert scalar("SELECT has_function_privilege('service_role','public.wallet_apply(uuid,numeric,text,text)','EXECUTE')")=='f'
        print('PASS: future signup 100,000, unchanged legacy balance, initial-credit uniqueness and RPC ACLs',flush=True)
        first=call(uid,'10.00','deposit','logical-one','original note')
        call(uid,'20','deposit','independent-key')
        assert first==call(uid,'10','deposit','logical-one','original note')
        shifted=sql("SET TimeZone='Asia/Dhaka'; SET ROLE service_role; SELECT public.wallet_apply('%s',10,'deposit','original note','logical-one');"%uid)
        assert json.loads(shifted)==first
        print('PASS: original-result replay and timezone stability',flush=True)
        for amount,kind,note in [('11','deposit','original note'),('10','withdrawal','original note'),('10','deposit','changed')]:
            call(uid,amount,kind,'logical-one',note,False)
        assert call(other,'10','deposit','logical-one','original note')['userId']==other
        print('PASS: mismatched payload denial and cross-user key isolation',flush=True)
        before=balance(uid)
        with ThreadPoolExecutor(max_workers=8) as pool:
            responses=list(pool.map(lambda _:call(uid,'5','deposit','concurrent-same-key'),range(16)))
        assert all(r==responses[0] for r in responses)
        assert scalar("SELECT count(*) FROM public.wallet_transactions WHERE user_id='%s' AND idempotency_key='concurrent-same-key'"%uid)=='1'
        assert scalar("SELECT ledger_balance=(%s::numeric+5) FROM public.wallets WHERE user_id='%s'"%(before,uid))=='t'
        print('PASS: concurrent same-key requests (16 requests, one balance change)',flush=True)
        # Independent keys are independent operations under concurrency.
        with ThreadPoolExecutor(max_workers=4) as pool:
            list(pool.map(lambda i:call(uid,'1','deposit','independent-'+str(i)),range(4)))
        print('PASS: concurrent independent keys',flush=True)
        race=user()
        with ThreadPoolExecutor(max_workers=2) as pool:
            futures=[pool.submit(call,race,'75000','withdrawal','withdraw-'+str(i)) for i in range(2)]
            outcomes=[]
            for f in futures:
                try: f.result(); outcomes.append(True)
                except AssertionError as error:
                    assert 'Insufficient available funds' in str(error)
                    outcomes.append(False)
        assert sum(outcomes)==1 and balance(race)=='25000.00'
        print('PASS: concurrent withdrawals cannot overdraw',flush=True)
        # Replay the original successful withdrawal after exhausting the remainder.
        old=call(uid,'1','withdrawal','old-withdraw')
        remaining=balance(uid); call(uid,remaining,'withdrawal','exhaust-rest')
        assert old==call(uid,'1','withdrawal','old-withdraw')
        print('PASS: successful withdrawal replay after funds exhausted',flush=True)
        for amount in ['0','-1','0.001','NaN','Infinity','-Infinity','1000000000000']:
            call(other,amount,'deposit','invalid-'+str(uuid.uuid4()),success=False)
        for kind in ['reset','buy','sell','initial_capital']:
            call(other,'1',kind,'invalid-kind-'+kind,success=False)
        call(other,'1','deposit','',success=False)
        print('PASS: invalid amounts, unsupported operations and empty key denied',flush=True)
        reserved=user()
        sql("UPDATE public.wallets SET reserved_balance=25000,available_balance=75000 WHERE user_id='%s';"%reserved)
        call(reserved,'80000','withdrawal','reserved-denied',success=False)
        call(reserved,'75000','withdrawal','reserved-allowed')
        assert balance(reserved)=='25000.00'
        assert scalar("SELECT available_balance::text FROM public.wallets WHERE user_id='%s'"%reserved)=='0.00'
        assert scalar("SET ROLE authenticated; SET request.jwt.claim.sub='%s'; SELECT count(*) FROM public.profiles WHERE id='%s'"%(uid,uid))=='1'
        assert scalar("SET ROLE authenticated; SET request.jwt.claim.sub='%s'; SELECT count(*) FROM public.profiles WHERE id='%s'"%(other,uid))=='0'
        print('PASS: reservation protection and own-profile RLS',flush=True)
        # Force a ledger failure AFTER the wallet UPDATE; both changes must roll back.
        sql("CREATE FUNCTION public.fixture_fail_ledger() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.note='force failure' THEN RAISE EXCEPTION 'fixture ledger failure'; END IF; RETURN NEW; END $$; CREATE TRIGGER fixture_failure BEFORE INSERT ON public.wallet_transactions FOR EACH ROW EXECUTE FUNCTION public.fixture_fail_ledger();")
        before=balance(other)
        call(other,'1','deposit','rollback-request','force failure',False)
        assert balance(other)==before
        assert scalar("SELECT count(*) FROM public.wallet_transactions WHERE idempotency_key='rollback-request'")=='0'
        print('PASS: ledger insert failure rolls back balance and key',flush=True)
        # Anonymous and cross-user profile writes are denied, even after grant rollback test.
        sql("SET ROLE authenticated; UPDATE public.profiles SET role='admin' WHERE id='%s';"%uid,False)
        # Actual Storage RLS checks against deliberately broad permissive policies.
        avatar='12345678-1234-4123-8123-123456789abc.png'
        sql("SET ROLE authenticated; SET request.jwt.claim.sub='%s'; INSERT INTO storage.objects(bucket_id,name) VALUES('profile-avatars','%s/%s');"%(uid,uid,avatar))
        assert scalar("SET ROLE authenticated; SET request.jwt.claim.sub='%s'; SELECT count(*) FROM storage.objects WHERE bucket_id='profile-avatars'"%other)=='0'
        sql("SET ROLE authenticated; SET request.jwt.claim.sub='%s'; INSERT INTO storage.objects(bucket_id,name) VALUES('profile-avatars','%s/%s');"%(other,uid,str(uuid.uuid4())+'.png'),False)
        assert scalar("SET ROLE anon; SELECT count(*) FROM storage.objects WHERE bucket_id='profile-avatars'")=='0'
        print('PASS: avatar folder and anonymous RLS isolation',flush=True)
        assert scalar("SELECT count(*) FROM public.wallets w LEFT JOIN (SELECT user_id,sum(amount) total FROM public.wallet_transactions GROUP BY user_id) t ON t.user_id=w.user_id WHERE w.ledger_balance IS DISTINCT FROM t.total")=='0'
        assert scalar("SELECT count(*) FROM public.wallets WHERE available_balance+reserved_balance<>ledger_balance")=='0'
        assert scalar("SELECT count(*) FROM public.wallet_transactions WHERE user_id='%s' AND idempotency_key IS NULL"%legacy)=='1'
        print('PASS: ledger reconciliation, reservation invariants and historical NULL keys',flush=True)
        balances=scalar("SELECT jsonb_object_agg(user_id,ledger_balance::text) FROM public.wallets")
        apply('03_wallet_idempotency_and_signup.down.sql')
        assert scalar("SELECT jsonb_object_agg(user_id,ledger_balance::text) FROM public.wallets")==balances
        print('PASS: wallet migration rollback preserves all balances',flush=True)
        print('PASS: isolated PostgreSQL migration, replay, concurrency, rollback, RLS and ledger checks.')
    finally:
        # Cleanup is scoped to the random container created by THIS invocation.
        # Never accepts an existing name or database target.
        if created:
            actual=docker('inspect','--format','{{index .Config.Labels "'+label+'"}}',name).stdout.strip()
            if actual!='true': raise RuntimeError('Refusing cleanup: container label mismatch')
            docker('rm','--force',name)
            print('PASS: removed only this run\'s labelled test container',flush=True)
if __name__=='__main__': main()
