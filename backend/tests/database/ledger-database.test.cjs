const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const runtime = process.env.DSE_PGLITE_PATH;
const { setup, rpc, owner, other } = require('./ledger-db-fixture.cjs');
test(
  'disposable PostgreSQL ledger acceptance',
  { skip: !runtime },
  async (t) => {
    const { PGlite } = require(runtime);
    const db = new PGlite();
    try {
      await setup(db);
      await db.exec(
        fs.readFileSync(
          path.join(
            __dirname,
            '../../proposals/ledger/01_ledger_read_page.up.sql',
          ),
          'utf8',
        ),
      );
      const call = (args) =>
        rpc(db, { p_user_id: owner, p_period: 'all', ...args });
      const before = await db.query(
        'SELECT (SELECT count(*)::text FROM public.trades) trades,(SELECT count(*)::text FROM public.wallet_transactions) cash',
      );
      await t.test(
        'exhaust every page beyond both old caps in exact global order',
        async () => {
          const expected = await db.query(
            "SELECT kind||':'||id::text id FROM (SELECT 'cash' kind,1 rank,id,created_at FROM wallet_transactions WHERE user_id=$1 UNION ALL SELECT 'shares',0,id,created_at FROM trades WHERE user_id=$1) q ORDER BY created_at DESC,rank DESC,id DESC",
            [owner],
          );
          const ids = [];
          let effective = null,
            after = null;
          for (let n = 0; n < 100; n++) {
            const page = await call({
              p_limit: 17,
              p_effective: effective,
              p_after: after,
            });
            assert.ok(page.entries.length <= 17);
            ids.push(...page.entries.map((e) => e.id));
            effective = page.effective;
            if (!page.hasMore) break;
            const last = page.entries.at(-1);
            after = {
              date: last.date,
              rank: last.sourceRank,
              id: last.sourceId,
            };
          }
          assert.equal(new Set(ids).size, ids.length);
          assert.deepEqual(
            ids,
            expected.rows.map((r) => r.id),
          );
          assert.ok(ids.length > 1200);
        },
      );
      await t.test(
        'actual recorded trade/cash values and all link classifications',
        async () => {
          for (const [id, status] of [
            ['1', 'missing'],
            ['2', 'inconsistent'],
            ['3', 'unavailable'],
            ['4', 'inconsistent'],
            ['5', 'verified'],
          ]) {
            const p = await call({ p_record_id: 'shares:' + id, p_limit: 1 });
            assert.equal(p.entries[0].settlement.status, status);
          }
          const zero = (await call({ p_record_id: 'shares:5', p_limit: 1 }))
            .entries[0];
          assert.equal(zero.fee, '0');
          assert.equal(zero.amount, null);
          assert.equal(zero.realizedPnl, null);
          assert.equal(zero.settlement.relatedRecordId, 'cash:2003');
          const buy = (
            await call({ p_record_id: 'shares:9007199254740995', p_limit: 1 })
          ).entries[0];
          assert.equal(buy.quantity, '2');
          assert.equal(buy.fee, '0.08');
          assert.equal(buy.total, '20.08');
          assert.equal(buy.settlement.status, 'verified');
          const sell = (
            await call({ p_record_id: 'shares:9007199254740994', p_limit: 1 })
          ).entries[0];
          assert.equal(sell.quantity, '-2');
          assert.equal(sell.total, '19.92');
          assert.equal(sell.realizedPnl, '0.00');
          const cash = (
            await call({
              p_record_id: buy.settlement.relatedRecordId,
              p_limit: 1,
            })
          ).entries[0];
          assert.equal(cash.amount, '-20.08');
          assert.equal(cash.fee, null);
          assert.equal(cash.symbol, 'GP');
        },
      );
      await t.test(
        'ambiguity is explicitly reported if uniqueness is damaged in a disposable database',
        async () => {
          await db.exec('BEGIN;DROP INDEX trades_user_idempotency_unique;');
          try {
            await db.exec(
              'INSERT INTO trades SELECT 99,user_id,symbol,side,quantity,price,fee,total,realized_pnl,created_at,idempotency_key FROM trades WHERE id=5',
            );
            const p = await call({ p_record_id: 'shares:5', p_limit: 1 });
            assert.equal(p.entries[0].settlement.status, 'ambiguous');
          } finally {
            await db.exec('ROLLBACK');
          }
        },
      );
      await t.test(
        'owner predicates, details outside date ranges, filters before limiting',
        async () => {
          assert.equal(
            (await call({ p_user_id: other, p_record_id: 'shares:5' })).entries
              .length,
            0,
          );
          assert.equal(
            (await call({ p_period: '1D', p_record_id: 'shares:5' })).entries[0]
              .id,
            'shares:5',
          );
          const symbol = await call({ p_symbol: 'GP', p_limit: 100 });
          assert.ok(symbol.entries.every((e) => e.symbol === 'GP'));
          const type = await call({ p_type: 'withdrawal', p_limit: 1 });
          assert.equal(type.entries[0].amount, '-1.01');
          assert.equal(
            (await call({ p_reference: 'cash:2005' })).entries[0].type,
            'initial_capital',
          );
          const uuid = (await call({ p_record_id: 'cash:2005' })).entries[0]
            .reference;
          assert.equal(
            (await call({ p_reference: uuid })).entries[0].id,
            'cash:2005',
          );
          assert.equal(
            (await call({ p_reference: 'cash:2005', p_kind: 'shares' })).entries
              .length,
            0,
          );
        },
      );
      await t.test(
        'UTC custom boundaries preserve final microseconds',
        async () => {
          const p = await call({
            p_period: 'custom',
            p_from: '2021-01-01',
            p_to: '2021-01-01',
            p_limit: 100,
          });
          assert.equal(p.effective.from, '2021-01-01T00:00:00.000000Z');
          assert.equal(p.effective.until, '2021-01-02T00:00:00.000000Z');
          assert.ok(p.entries.every((e) => e.date.startsWith('2021-01-01')));
          assert.ok(p.entries.some((e) => !e.date.endsWith('.000000Z')));
          await db.exec('BEGIN');
          try {
            await db.exec(
              "INSERT INTO wallet_transactions(id,user_id,type,amount,balance_after,created_at) VALUES (8001,'" +
                owner +
                "','withdrawal',-1,99,'2020-12-31T23:59:59.999999Z'),(8002,'" +
                owner +
                "','withdrawal',-1,99,'2021-01-01T00:00:00Z'),(8003,'" +
                owner +
                "','withdrawal',-1,99,'2021-01-01T23:59:59.999999Z'),(8004,'" +
                owner +
                "','withdrawal',-1,99,'2021-01-02T00:00:00Z')",
            );
            const bounds = await call({
              p_period: 'custom',
              p_from: '2021-01-01',
              p_to: '2021-01-01',
              p_type: 'withdrawal',
            });
            assert.deepEqual(
              bounds.entries.map((e) => e.id),
              ['cash:8003', 'cash:8002'],
            );
          } finally {
            await db.exec('ROLLBACK');
          }
        },
      );
      await t.test(
        'calendar month/year and rolling hour semantics are database UTC operations',
        async () => {
          const r = await db.query("SET timezone='UTC';");
          void r;
          const values = await db.query(
            "SELECT ('2024-03-31T12:34:56Z'::timestamptz-interval '1 month')::text m,('2024-02-29T12:34:56Z'::timestamptz-interval '1 year')::text y",
          );
          assert.match(values.rows[0].m, /2024-02-29 12:34:56/);
          assert.match(values.rows[0].y, /2023-02-28 12:34:56/);
          for (const period of ['1D', '1W', '1M', '1Y']) {
            const p = await call({ p_period: period });
            assert.equal(p.effective.period, period);
            assert.equal(p.entries.length, 0);
            const expected = await db.query(
              'SELECT to_char(($1::timestamptz-$2::interval) AT TIME ZONE \'UTC\',\'YYYY-MM-DD"T"HH24:MI:SS.US"Z"\') v',
              [
                p.effective.anchor,
                {
                  '1D': '24 hours',
                  '1W': '7 days',
                  '1M': '1 month',
                  '1Y': '1 year',
                }[period],
              ],
            );
            assert.equal(p.effective.from, expected.rows[0].v);
          }
        },
      );
      await t.test(
        'new transactions do not shift an anchored keyset browse',
        async () => {
          const first = await call({ p_limit: 5 });
          const last = first.entries.at(-1);
          await db.exec(
            "INSERT INTO wallet_transactions(id,user_id,type,amount,balance_after,created_at) VALUES(999999,'" +
              owner +
              "','deposit',1,101,clock_timestamp())",
          );
          const next = await call({
            p_limit: 5,
            p_effective: first.effective,
            p_after: {
              date: last.date,
              rank: last.sourceRank,
              id: last.sourceId,
            },
          });
          assert.ok(next.entries.every((e) => e.id !== 'cash:999999'));
          assert.ok(
            next.entries.every(
              (e) => !first.entries.some((f) => f.id === e.id),
            ),
          );
          await db.exec('DELETE FROM wallet_transactions WHERE id=999999');
        },
      );
      await t.test(
        'RPC permissions and RLS interaction fail closed for ordinary roles',
        async () => {
          const flags = await db.query(
            "SELECT has_function_privilege('anon','public.ledger_read_page(uuid,text,date,date,text,text,text,text,integer,jsonb,jsonb,text)','EXECUTE') anon,has_function_privilege('authenticated','public.ledger_read_page(uuid,text,date,date,text,text,text,text,integer,jsonb,jsonb,text)','EXECUTE') auth",
          );
          assert.deepEqual(flags.rows[0], { anon: false, auth: false });
          await db.exec('SET ROLE authenticated');
          try {
            await assert.rejects(call({}), /permission denied/);
            assert.equal(
              (await db.query('SELECT * FROM trades')).rows.length,
              0,
            );
          } finally {
            await db.exec('RESET ROLE');
          }
          await db.exec('SET ROLE service_role');
          try {
            assert.ok((await call({})).entries.length);
          } finally {
            await db.exec('RESET ROLE');
          }
        },
      );
      await t.test(
        'read operations do not alter data; bad arguments are rejected; index plans exist',
        async () => {
          await db.exec('BEGIN READ ONLY');
          try {
            assert.ok((await call({})).entries.length);
          } finally {
            await db.exec('ROLLBACK');
          }
          assert.deepEqual(
            (
              await db.query(
                'SELECT (SELECT count(*)::text FROM public.trades) trades,(SELECT count(*)::text FROM public.wallet_transactions) cash',
              )
            ).rows,
            before.rows,
          );
          await assert.rejects(
            call({ p_limit: 101 }),
            /Invalid ledger request/,
          );
          const plan = await db.query(
            'EXPLAIN (FORMAT JSON) SELECT id FROM wallet_transactions WHERE user_id=$1 ORDER BY created_at DESC,id DESC LIMIT 26',
            [owner],
          );
          assert.match(
            JSON.stringify(plan.rows),
            /ledger_wallet_user_time_id_idx/,
          );
        },
      );
      await t.test('rollback removes only ledger objects', async () => {
        const rollback = fs
          .readFileSync(
            path.join(
              __dirname,
              '../../proposals/ledger/04_ledger.rollback.sql',
            ),
            'utf8',
          )
          .replace(/--.*$/gm, '');
        for (const statement of rollback
          .split(';')
          .map((s) => s.trim())
          .filter(Boolean))
          await db.exec(statement);
        assert.equal(
          (
            await db.query(
              "SELECT to_regprocedure('public.ledger_read_page(uuid,text,date,date,text,text,text,text,integer,jsonb,jsonb,text)') f",
            )
          ).rows[0].f,
          null,
        );
        assert.equal(
          (
            await db.query(
              "SELECT to_regclass('public.ledger_wallet_user_time_id_idx') i",
            )
          ).rows[0].i,
          null,
        );
        assert.deepEqual(
          (
            await db.query(
              'SELECT (SELECT count(*)::text FROM public.trades) trades,(SELECT count(*)::text FROM public.wallet_transactions) cash',
            )
          ).rows,
          before.rows,
        );
      });
    } finally {
      await db.close();
    }
  },
);
