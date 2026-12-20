require('reflect-metadata');
const { test } = require('node:test'),
  assert = require('node:assert/strict');
const { LedgerController } = require('../dist/controllers/ledger.controller');
const { LedgerModel } = require('../dist/models/ledger.model');
const { ledgerQuery, recordId } = require('../dist/controllers/ledger-query');
const { readCursor, signCursor } = require('../dist/models/ledger-cursor');
const config = require('../dist/config');
const owner = '11111111-1111-4111-8111-111111111111';
process.env.LEDGER_CURSOR_SECRET =
  'synthetic-test-only-key-not-a-production-secret';
const effective = {
  period: 'all',
  anchor: '2026-11-17T12:00:00.123456Z',
  from: null,
  until: '2026-11-17T12:00:00.123456Z',
};
const key = {
  date: '2026-11-17T00:00:00.123456Z',
  rank: 1,
  id: '9007199254740993',
};
const cash = {
  id: 'cash:9007199254740993',
  sourceId: '9007199254740993',
  sourceRank: 1,
  date: key.date,
  kind: 'cash',
  type: 'buy',
  category: 'buy',
  symbol: 'GP',
  quantity: null,
  amount: '-1004.10',
  fee: null,
  price: null,
  total: null,
  realizedPnl: null,
  balanceAfter: '9007199254740993.99',
  reference: '12345678-1234-4123-8123-123456789abc',
  note: null,
  settlement: {
    status: 'verified',
    tradeId: '1',
    cashTransactionId: '9007199254740993',
    cashReferenceId: '12345678-1234-4123-8123-123456789abc',
    relatedRecordId: 'shares:1',
    method: 'owner-and-trade-prefixed-idempotency-key',
  },
};
const trade = {
  ...cash,
  id: 'shares:1',
  sourceId: '1',
  sourceRank: 0,
  kind: 'shares',
  quantity: '10',
  amount: null,
  fee: '4.00',
  price: '100.01',
  total: '1004.10',
  balanceAfter: null,
  reference: '1',
  settlement: { ...cash.settlement, relatedRecordId: cash.id },
};
function rpc(reply) {
  const calls = [];
  config.supabase = () => ({
    rpc: (name, args) => {
      assert.equal(name, 'ledger_read_page');
      calls.push(args);
      return {
        abortSignal: (signal) => {
          assert.ok(signal instanceof AbortSignal);
          return Promise.resolve(
            typeof reply === 'function' ? reply(args) : reply,
          );
        },
      };
    },
  });
  return calls;
}
test('controller delegates authenticated owner only; detail IDs are namespaced', async () => {
  const calls = [];
  const c = new LedgerController({
    readPage: (id, q) => calls.push([id, q]),
    readRecord: (id, key) => calls.push([id, key]),
  });
  c.getLedger(
    { user: { id: owner }, body: { userId: 'other' } },
    { period: 'all' },
  );
  c.getRecord({ user: { id: owner } }, 'cash:14');
  assert.equal(calls[0][0], owner);
  assert.equal(calls[1][1], 'cash:14');
  assert.equal(calls[0][1].limit, 25);
});
for (const query of [
  { kind: 'bad' },
  { type: 'fee' },
  { period: '30D' },
  { from: '2026-11-01' },
  { period: 'custom' },
  { period: 'custom', from: '2026-02-30' },
  { period: 'custom', from: '2026-11-18', to: '2026-11-17' },
  { limit: '0' },
  { limit: '101' },
  { limit: '1e2' },
  { symbol: 'GP%' },
  { kind: ['cash', 'shares'] },
  { cursor: ['x', 'y'] },
  { userId: 'other' },
  { kind: 'shares', type: 'deposit' },
  { from: '' },
  { offset: '700' },
  { reference: '1' },
  { reference: 'cash:9223372036854775808' },
]) {
  test('query rejection ' + JSON.stringify(query), () =>
    assert.throws(() => ledgerQuery(query), { status: 400 }),
  );
}
test('periods, symbol normalization, custom dates, exact reference and limit validation', () => {
  assert.equal(ledgerQuery({}).period, '1M');
  for (const p of ['1D', '1W', '1M', '1Y', 'all'])
    assert.equal(ledgerQuery({ period: p }).period, p);
  assert.equal(
    ledgerQuery({
      period: 'custom',
      from: '2024-02-29',
      symbol: 'gp',
      reference: 'shares:9007199254740993',
      limit: '100',
    }).symbol,
    'GP',
  );
  for (const id of ['1', 'cash:-1', 'cash:1.0', 'cash:9223372036854775808'])
    assert.throws(() => recordId(id), { status: 400 });
});
test('cursor binds owner, canonical filter, bounds, bigint key, version, expiry and signature', () => {
  const q = ledgerQuery({ period: 'all' }),
    token = signCursor(owner, q, effective, key);
  assert.equal(readCursor(token, owner, q).after.id, key.id);
  assert.throws(() => readCursor(token, 'other', q), { code: 'invalidInput' });
  assert.throws(
    () =>
      readCursor(token, owner, ledgerQuery({ period: 'all', symbol: 'GP' })),
    { code: 'invalidInput' },
  );
  assert.throws(() => readCursor(token.slice(0, -3) + 'xxx', owner, q), {
    code: 'invalidInput',
  });
  assert.throws(
    () =>
      readCursor(
        signCursor(owner, q, effective, key, Date.now() - 1),
        owner,
        q,
      ),
    { code: 'invalidInput' },
  );
  assert.throws(() => readCursor('x'.repeat(5000), owner, q), { code: 'invalidInput' });
});
test('Model uses owner-scoped bounded RPC, preserves exact values and signs anchored continuation', async () => {
  const calls = rpc({
      data: { entries: [cash], effective, hasMore: true },
      error: null,
    }),
    model = new LedgerModel(),
    q = ledgerQuery({ period: 'all' });
  const page = await model.readPage(owner, q);
  assert.equal(page.entries[0].amount, cash.amount);
  assert.equal(page.pagination.totalCount, null);
  assert.equal(calls[0].p_user_id, owner);
  assert.equal(calls[0].p_limit, 25);
  assert.equal(calls[0].p_period, 'all');
  await model.readPage(owner, { ...q, cursor: page.pagination.nextCursor });
  assert.deepEqual(calls[1].p_after, key);
  assert.deepEqual(calls[1].p_effective, effective);
  await model.readPage(owner, { ...q, cursor: page.pagination.pageCursor });
  assert.equal(calls[2].p_after, null);
  assert.deepEqual(calls[2].p_effective, effective);
});
test('details fetch verified related record outside page filters and never accept a broken reciprocal link', async () => {
  const calls = rpc((args) => ({
    data: {
      entries: [args.p_record_id === cash.id ? cash : trade],
      effective,
      hasMore: false,
    },
    error: null,
  }));
  const result = await new LedgerModel().readRecord(owner, 'shares:1');
  assert.equal(result.relatedEntry.id, cash.id);
  assert.ok(calls.every((c) => c.p_user_id === owner && c.p_period === 'all'));
  rpc({ data: { entries: [], effective, hasMore: false }, error: null });
  await assert.rejects(new LedgerModel().readRecord(owner, 'shares:99'), {
    code: 'notFound',
  });
  rpc({ data: { entries: [trade], effective, hasMore: false }, error: null });
  await assert.rejects(new LedgerModel().readRecord(owner, 'shares:1'), {
    code: 'unavailable',
  });
});
test('missing secret, database errors and malformed exact numeric records fail safely', async () => {
  const saved = process.env.LEDGER_CURSOR_SECRET;
  delete process.env.LEDGER_CURSOR_SECRET;
  await assert.rejects(new LedgerModel().readPage(owner, ledgerQuery({})), {
    code: 'unavailable',
  });
  process.env.LEDGER_CURSOR_SECRET = saved;
  rpc({ error: { message: 'fixture-secret-do-not-leak' }, data: null });
  await assert.rejects(
    new LedgerModel().readPage(owner, ledgerQuery({})),
    (e) => e.code === 'unavailable' && !e.message.includes('fixture-secret'),
  );
  rpc({
    data: { entries: [{ ...cash, amount: 10 }], effective, hasMore: false },
    error: null,
  });
  await assert.rejects(new LedgerModel().readPage(owner, ledgerQuery({})), {
    code: 'unavailable',
  });
});
test('HTTP auth/MFA protect list and details; repeated values and client ownership rejected before read', async () => {
  const { NestFactory } = require('@nestjs/core'),
    { AppModule } = require('../dist/app.module'),
    { UserModel } = require('../dist/models/user.model');
  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api');
  let reads = 0;
  app.get(UserModel).resolveIdentity = async (token) =>
    ['aal1', 'aal2'].includes(token)
      ? { id: owner, role: 'user', aal: token }
      : null;
  app.get(UserModel).walletAccess = async (token) => ({
    allowed: token === 'aal2',
  });
  app.get(LedgerModel).readPage = async (id) => {
    assert.equal(id, owner);
    reads++;
    return { entries: [] };
  };
  app.get(LedgerModel).readRecord = async (id, key) => {
    assert.equal(id, owner);
    assert.equal(key, 'cash:14');
    reads++;
    return { entry: cash };
  };
  try {
    await app.listen(0, '127.0.0.1');
    const url =
        'http://127.0.0.1:' +
        app.getHttpServer().address().port +
        '/api/ledger',
      headers = { Authorization: 'Bearer aal2' };
    for (const suffix of ['', '/cash:14']) {
      assert.equal((await fetch(url + suffix)).status, 401);
      assert.equal(
        (
          await fetch(url + suffix, {
            headers: { Authorization: 'Bearer aal1' },
          })
        ).status,
        403,
      );
    }
    assert.equal(reads, 0);
    for (const suffix of [
      '?userId=other',
      '?kind=cash&kind=cash',
      '?period=all&period=1M',
      '/cash:14?userId=other',
    ]) {
      assert.equal((await fetch(url + suffix, { headers })).status, 400);
    }
    for (const suffix of ['', '/cash:14']) {
      const result = await fetch(url + suffix, { headers });
      assert.equal(result.status, 200);
      assert.equal(result.headers.get('cache-control'), 'private, no-store');
    }
    assert.equal(reads, 2);
  } finally {
    await app.close();
  }
});
