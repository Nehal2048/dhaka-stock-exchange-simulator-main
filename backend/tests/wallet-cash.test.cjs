require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const config = require('../dist/config');
const { WalletModel, walletAmount } = require('../dist/models/wallet.model');
const { UserModel } = require('../dist/models/user.model');
const owner = '00000000-0000-0000-0000-000000000001';
const referenceId = '12345678-1234-4123-8123-123456789abc';
function installRpc(handler) {
  config.supabase = () => ({
    rpc: (name, args) => {
      assert.equal(name, 'wallet_apply');
      assert.deepEqual(Object.keys(args).sort(), [
        'p_amount',
        'p_idempotency_key',
        'p_note',
        'p_type',
        'p_user_id',
      ]);
      return {
        abortSignal: (signal) => {
          assert.ok(signal instanceof AbortSignal);
          return handler(args);
        },
      };
    },
  });
}
function result(args) {
  return {
    data: {
      id: '9007199254740993',
      referenceId,
      userId: args.p_user_id,
      type: args.p_type,
      amount: (args.p_type === 'withdrawal' ? '-' : '') + args.p_amount,
      balanceAfter: '100010.00',
      note: null,
      createdAt: '2026-11-09T00:00:00.000000Z',
      idempotencyKey: args.p_idempotency_key,
    },
    error: null,
  };
}
test('exact positive cents and upper bound are enforced before calling database', async () => {
  assert.equal(walletAmount('00010.5'), '10.50');
  assert.equal(walletAmount('999999999999.99'), '999999999999.99');
  config.supabase = () => {
    throw new Error('Must not connect');
  };
  for (const amount of [
    0,
    1,
    null,
    undefined,
    '0',
    '0.00',
    '-1',
    'NaN',
    'Infinity',
    '1e2',
    '1.001',
    '1000000000000',
    ' 1',
    '1.',
  ])
    await assert.rejects(
      new WalletModel().deposit(owner, amount, 'request-key'),
      { code: 'invalidInput' },
    );
  await assert.rejects(new WalletModel().deposit(owner, '1', ''), {
    code: 'invalidInput',
  });
});
test('deposit and withdrawal use only five approved RPC fields, null note and exact signed result', async () => {
  installRpc(async (args) => result(args));
  const model = new WalletModel();
  assert.equal(
    (await model.deposit(owner, '10.5', 'request-key')).amount,
    '10.50',
  );
  assert.equal(
    (await model.withdraw(owner, '10.50', 'request-key')).amount,
    '-10.50',
  );
});
test('repeated/concurrent requests keep same key and return original RPC result', async () => {
  let calls = [];
  installRpc(async (args) => {
    calls.push(args);
    return result(args);
  });
  const model = new WalletModel();
  const values = await Promise.all(
    Array.from({ length: 8 }, () => model.deposit(owner, '10', 'repeat-key')),
  );
  assert.ok(
    calls.every(
      (a) =>
        a.p_user_id === owner &&
        a.p_idempotency_key === 'repeat-key' &&
        a.p_amount === '10.00',
    ),
  );
  assert.ok(
    values.every((v) => JSON.stringify(v) === JSON.stringify(values[0])),
  );
  // Database duplicate prevention was tested in the disposable PostgreSQL suite;
  // this mock verifies caller behavior only, not a new concurrency proof.
});
test('insufficient funds, key mismatch and missing wallet have controlled domain codes', async () => {
  for (const [error, failure] of [
    [{ code: '23514', message: 'Insufficient available funds' }, 'invalidInput'],
    [{ code: '22023', message: 'private SQL detail' }, 'conflict'],
    [{ code: 'P0002', message: 'private SQL detail' }, 'notFound'],
  ]) {
    installRpc(async () => ({ data: null, error }));
    await assert.rejects(
      new WalletModel().withdraw(owner, '1', 'request-key'),
      (e) => e.code === failure && !e.message.includes('private SQL'),
    );
  }
});
test('timeout and database failures preserve uncertain outcome without leaking credentials', async () => {
  for (const behavior of [
    () => Promise.reject(new Error('fixture-service-secret')),
    async () => ({
      data: null,
      error: { code: '42501', message: 'fixture-service-secret' },
    }),
    async () => ({
      data: null,
      error: { code: '40001', message: 'retry serialization' },
    }),
  ]) {
    installRpc(behavior);
    await assert.rejects(
      new WalletModel().deposit(owner, '1', 'request-key'),
      (e) =>
        e.code === 'unavailable' &&
        e.message.includes('same key') &&
        !e.message.includes('fixture-service-secret'),
    );
  }
});
test('incorrect user/key result is not reported as success; trade/reset remain unavailable', async () => {
  installRpc(async (args) => {
    const r = result(args);
    r.data.userId = 'other';
    return r;
  });
  await assert.rejects(new WalletModel().deposit(owner, '1', 'request-key'), {
    code: 'unavailable',
  });
  await assert.rejects(new WalletModel().debit(owner, 1, 'note'), {
    code: 'unavailable',
  });
  await assert.rejects(new WalletModel().credit(owner, 1, 'note'), {
    code: 'unavailable',
  });
  await assert.rejects(new WalletModel().getAvailableBalance(owner), {
    code: 'unavailable',
    message: 'Trading integration requires decimal amounts and atomic trade-plus-ledger settlement',
  });
});
test('HTTP integration: auth denial, DTO validation, session identity and safe cash result', async () => {
  const { NestFactory } = require('@nestjs/core');
  const { ValidationPipe } = require('@nestjs/common');
  const { AppModule } = require('../dist/app.module');
  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
  app.get(UserModel).resolveIdentity = async (token) =>
    token === 'fixture-token' ? { id: owner } : null;
  app.get(UserModel).walletAccess = async () => ({allowed: true});
  let seen = [];
  installRpc(async (args) => {
    seen.push(args);
    return result(args);
  });
  try {
    await app.listen(0, '127.0.0.1');
    const base = `http://127.0.0.1:${app.getHttpServer().address().port}/api/wallet`;
    const post = (path, body, auth = true) =>
      fetch(base + path, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(auth ? { Authorization: 'Bearer fixture-token' } : {}),
        },
        body: JSON.stringify(body),
      });
    assert.equal(
      (
        await post(
          '/deposit',
          { amount: '1', idempotencyKey: 'http-key-1' },
          false,
        )
      ).status,
      401,
    );
    for (const body of [
      { amount: 1, idempotencyKey: 'http-key-1' },
      { amount: '0', idempotencyKey: 'http-key-1' },
      { amount: '1.001', idempotencyKey: 'http-key-1' },
      { amount: '1' },
    ])
      assert.equal((await post('/deposit', body)).status, 400);
    for (const path of ['/deposit', '/withdraw']) {
      const response = await post(path, {
        amount: '1.25',
        idempotencyKey: 'http-key-1',
        userId: 'victim',
        p_user_id: 'victim',
        type: 'initial_capital',
      });
      assert.equal(response.status, 201);
      const data = await response.json();
      assert.equal(data.userId, owner);
      assert.equal(data.referenceId, referenceId);
      assert.equal(response.headers.get('cache-control'), 'private, no-store');
      assert.deepEqual(Object.keys(data).sort(), [
        'amount',
        'balanceAfter',
        'createdAt',
        'id',
        'idempotencyKey',
        'note',
        'referenceId',
        'type',
        'userId',
      ]);
    }
    assert.equal(seen.length, 2);
    assert.ok(seen.every((a) => a.p_user_id === owner));
    assert.equal((await post('/reset', {})).status, 404);
  } finally {
    await app.close();
  }
});
