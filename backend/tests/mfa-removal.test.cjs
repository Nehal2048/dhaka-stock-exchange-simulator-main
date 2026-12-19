require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { UserModel } = require('../dist/models/user.model');
const owner = '11111111-1111-4111-8111-111111111111';
const factorId = '22222222-2222-4222-8222-222222222222';
function fixture(options = {}) {
  const model = new UserModel();
  let removed = false;
  let writes = 0;
  let refreshes = 0;
  model.resolveIdentity = async () =>
    options.expired
      ? null
      : { id: owner, role: options.role ?? 'user', aal: options.aal ?? 'aal2' };
  const factor = {
    id: factorId,
    factor_type: 'totp',
    status: options.unverified ? 'unverified' : 'verified',
  };
  const client = {
    auth: {
      getUser: async () => ({
        data: { user: { id: options.otherSession ? 'other' : owner } },
        error: null,
      }),
      refreshSession: async () => {
        refreshes++;
        return options.refreshFailure
          ? {
              data: { session: null, user: null },
              error: { message: 'private' },
            }
          : {
              data: {
                session: {
                  access_token: 'new-access',
                  refresh_token: 'new-refresh',
                },
                user: { id: owner },
              },
              error: null,
            };
      },
      mfa: {
        listFactors: async () =>
          options.listFailure
            ? { data: null, error: { message: 'private' } }
            : {
                data: {
                  all: removed || options.crossUser ? [] : [factor],
                  totp:
                    removed || options.crossUser || options.unverified
                      ? []
                      : [factor],
                },
                error: null,
              },
        getAuthenticatorAssuranceLevel: async () => ({
          data: {
            currentLevel: removed ? 'aal1' : (options.aal ?? 'aal2'),
            nextLevel: removed ? 'aal1' : 'aal2',
            currentAuthenticationMethods: options.amr ?? [
              {
                method: 'totp',
                timestamp: Date.now() / 1000 - (options.age ?? 5),
              },
            ],
          },
          error: options.assuranceFailure ? {} : null,
        }),
        unenroll: async (args) => {
          assert.deepEqual(args, { factorId });
          writes++;
          if (options.throwFailure) throw new Error('private-token');
          if (options.providerError)
            return {
              error: {
                status: options.providerError,
                message: 'private-token',
              },
            };
          removed = true;
          return { data: { id: factorId }, error: null };
        },
      },
    },
  };
  model.session = async (a, r) => {
    assert.equal(a, 'owner-access');
    assert.equal(r, 'owner-refresh');
    return client;
  };
  return {
    model,
    client,
    run: (id = factorId) =>
      model.security('owner-access', 'owner-refresh', 'unenroll', id),
    get writes() {
      return writes;
    },
    get refreshes() {
      return refreshes;
    },
  };
}
test('owner with fresh AAL2 removes only the selected own TOTP and refreshes session/status', async () => {
  const f = fixture();
  const r = await f.run();
  assert.equal(f.writes, 1);
  assert.equal(f.refreshes, 1);
  assert.equal(r.removed, true);
  assert.equal(r.status.factors.length, 0);
  assert.equal(r.status.assurance.currentLevel, 'aal1');
  assert.equal(r.session.accessToken, 'new-access');
});
test('AAL1 verified-factor removal is denied before mutation', async () => {
  const f = fixture({ aal: 'aal1' });
  await assert.rejects(f.run(), { code: 'forbidden' });
  assert.equal(f.writes, 0);
});
test('stale, absent, future and unavailable MFA proof fail closed', async () => {
  for (const o of [
    { age: 601 },
    { age: -60 },
    { amr: [] },
    { amr: ['totp'] },
    { assuranceFailure: true },
  ]) {
    const f = fixture(o);
    await assert.rejects(f.run(), { code: 'forbidden' });
    assert.equal(f.writes, 0);
  }
});
test('cross-user factor IDs and mismatched sessions are rejected', async () => {
  for (const o of [{ crossUser: true }, { otherSession: true }]) {
    const f = fixture(o);
    await assert.rejects(f.run());
    assert.equal(f.writes, 0);
  }
});
test('expired account session and malformed IDs never call unenroll', async () => {
  const f = fixture({ expired: true });
  await assert.rejects(f.run(), { code: 'unauthenticated' });
  assert.equal(f.writes, 0);
  for (const id of [null, undefined, '../factor', 'not-a-uuid'])
    await assert.rejects(
      f.model.removeAuthenticator('owner-access', 'owner-refresh', id),
      { code: 'invalidInput' },
    );
});
test('repeated removal returns not-found instead of claiming a second success', async () => {
  const f = fixture();
  await f.run();
  await assert.rejects(f.run(), { code: 'invalidInput' });
  assert.equal(f.writes, 1);
});
test('mandatory admin or unknown-role accounts cannot lose a verified factor', async () => {
  for (const role of ['admin', 'unknown']) {
    const f = fixture({ role });
    await assert.rejects(f.run(), { code: 'forbidden' });
    assert.equal(f.writes, 0);
  }
});
test('global mandatory policy blocks verified removal even with multiple factors', async () => {
  const old = process.env.MFA_REQUIRED;
  try {
    process.env.MFA_REQUIRED = 'true';
    const f = fixture();
    const originalList = f.client.auth.mfa.listFactors;
    f.client.auth.mfa.listFactors = async () => {
      const result = await originalList();
      result.data.all.push({
        id: '33333333-3333-4333-8333-333333333333',
        factor_type: 'totp',
        status: 'verified',
      });
      return result;
    };
    const results = await Promise.allSettled([f.run(), f.run()]);
    assert.ok(
      results.every((r) => r.status === 'rejected' && r.reason.code === 'forbidden'),
    );
    assert.equal(f.writes, 0);
  } finally {
    if (old === undefined) delete process.env.MFA_REQUIRED;
    else process.env.MFA_REQUIRED = old;
  }
});
test('unverified own TOTP cleanup is allowed without weakening verified-factor policy', async () => {
  const f = fixture({ unverified: true, aal: 'aal1', role: 'admin' });
  assert.equal((await f.run()).removed, true);
});
test('provider denial and uncertain failures use controlled errors without private details', async () => {
  for (const o of [
    { providerError: 401 },
    { providerError: 403 },
    { providerError: 500 },
    { throwFailure: true },
    { listFailure: true },
  ]) {
    const f = fixture(o);
    await assert.rejects(
      f.run(),
      (e) =>
        ['unauthenticated', 'forbidden', 'unavailable'].includes(e.code) && !e.message.includes('private'),
    );
    assert.equal(f.refreshes, 0);
  }
});
test('successful removal followed by refresh failure reports committed removal and requires fresh login', async () => {
  const f = fixture({ refreshFailure: true });
  const r = await f.run();
  assert.equal(r.removed, true);
  assert.equal(r.reauthenticationRequired, true);
  assert.equal(r.session, null);
  assert.equal(r.status, null);
  assert.equal(f.writes, 1);
});
test('session setup rejects refresh tokens resolving to another user', async () => {
  const config = require('../dist/config');
  const original = config.supabase;
  try {
    const m = new UserModel();
    m.resolveIdentity = async () => ({ id: owner });
    config.supabase = () => ({
      auth: {
        setSession: async () => ({
          data: { user: { id: 'other' } },
          error: null,
        }),
      },
    });
    await assert.rejects(m.session('a', 'r'), { code: 'unauthenticated' });
  } finally {
    config.supabase = original;
  }
});
test('HTTP security route enforces auth, DTO validation, ownership and no-store', async () => {
  const { NestFactory } = require('@nestjs/core');
  const { ValidationPipe } = require('@nestjs/common');
  const { AppModule } = require('../dist/app.module');
  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
  const model = app.get(UserModel);
  const f = fixture();
  model.resolveIdentity = async (token) =>
    token === 'owner-access' ? { id: owner, role: 'user', aal: 'aal2' } : null;
  model.session = f.model.session;
  try {
    await app.listen(0, '127.0.0.1');
    const url = `http://127.0.0.1:${app.getHttpServer().address().port}/api/profile/security`;
    const post = (body, auth = true) =>
      fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(auth ? { Authorization: 'Bearer owner-access' } : {}),
        },
        body: JSON.stringify(body),
      });
    const body = {
      action: 'unenroll',
      factorId,
      refreshToken: 'owner-refresh',
    };
    assert.equal((await post(body, false)).status, 401);
    assert.equal((await post({ ...body, factorId: 'bad' })).status, 400);
    assert.equal((await post({ ...body, factorId: null })).status, 400);
    const response = await post({ ...body, userId: 'victim', role: 'admin' });
    assert.equal(response.status, 201);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.equal((await response.json()).removed, true);
    assert.equal(f.writes, 1);
    assert.equal((await post(body)).status, 400);
  } finally {
    await app.close();
  }
});
