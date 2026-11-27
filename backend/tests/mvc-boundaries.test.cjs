require('reflect-metadata');
const { test } = require('node:test'),
  assert = require('node:assert/strict');
const config = require('../dist/config');
const { UserModel } = require('../dist/models/user.model');
const { AuthGuard } = require('../dist/auth.guard');
const { mandatoryMfa } = require('../dist/models/user/account-security-policy');
const id = '11111111-1111-4111-8111-111111111111';
function provider(options = {}) {
  const selections = [],
    revocations = [];
  let storage = 0;
  config.supabase = () => ({
    auth: {
      getUser: async () => ({
        data: {
          user: options.invalid
            ? null
            : {
                id,
                email: 'synthetic@example.invalid',
                user_metadata: { role: 'admin' },
                factors: [
                  { id: 'owned', factor_type: 'totp', status: 'verified' },
                ],
              },
        },
        error: null,
      }),
      getClaims: async () => ({
        data: {
          claims: { sub: options.wrongOwner ? 'other' : id, aal: 'aal2' },
        },
        error: null,
      }),
      setSession: async (args) => {
        assert.equal(args.access_token, 'owner-access');
        return { data: { user: { id } }, error: null };
      },
      admin: {
        signOut: async (token, scope) => {
          revocations.push({ token, scope });
          return { error: options.revokeError ? { message: 'private' } : null };
        },
      },
      mfa: {
        getAuthenticatorAssuranceLevel: async () => ({
          data: { currentLevel: 'aal2', nextLevel: 'aal2' },
          error: null,
        }),
        enroll: async () => ({ data: { id: 'synthetic-factor' }, error: null }),
      },
    },
    from: (table) => {
      assert.equal(table, 'profiles');
      return {
        select: (columns) => {
          selections.push(columns);
          assert.equal(columns, 'role');
          return {
            eq: (column, owner) => {
              assert.equal(column, 'id');
              assert.equal(owner, id);
              return {
                maybeSingle: async () => ({
                  data: { role: options.role || 'user' },
                  error: null,
                }),
              };
            },
          };
        },
      };
    },
    get storage() {
      storage++;
      throw new Error('Authorization must not hydrate avatars');
    },
  });
  return {
    selections,
    revocations,
    get storage() {
      return storage;
    },
  };
}
test('principal is minimal, trusted and resolves role without profile/avatar hydration', async () => {
  const p = provider();
  const model = new UserModel();
  model.findByToken = async () => {
    throw new Error('Full profile forbidden');
  };
  assert.deepEqual(await model.resolveIdentity('owner-access'), {
    id,
    role: 'user',
    aal: 'aal2',
  });
  await model.session('owner-access', 'owner-refresh');
  assert.equal(p.storage, 0);
  assert.deepEqual(p.selections, ['role', 'role']);
  assert.equal(
    await (provider({ wrongOwner: true }), new UserModel()).resolveIdentity(
      'owner-access',
    ),
    null,
  );
});
test('AuthGuard only resolves the authorization principal', async () => {
  const req = { headers: { authorization: 'Bearer owner-access' } };
  await new AuthGuard({
    resolveIdentity: async () => ({ id, role: 'user', aal: 'aal2' }),
    findByToken: async () => {
      throw new Error('Hydration forbidden');
    },
  }).canActivate({ switchToHttp: () => ({ getRequest: () => req }) });
  assert.deepEqual(Object.keys(req.user).sort(), ['aal', 'id', 'role']);
  assert.equal(req.accessToken, 'owner-access');
});
test('mandatory MFA accepts explicit values and fails closed for invalid configuration', () => {
  for (const setting of [undefined, 'false'])
    assert.equal(mandatoryMfa('user', setting), false);
  for (const setting of ['true', '', 'TRUE', '0', 'unexpected'])
    assert.equal(mandatoryMfa('user', setting), true);
  for (const role of ['admin', 'unknown'])
    for (const setting of [undefined, 'false', 'true'])
      assert.equal(mandatoryMfa(role, setting), true);
});
test('authenticated session/MFA operations never require full profile hydration', async () => {
  const p = provider(),
    model = new UserModel();
  model.findByToken = async () => {
    throw new Error('Hydration forbidden');
  };
  assert.equal(
    (await model.security('owner-access', 'owner-refresh', 'enroll')).id,
    'synthetic-factor',
  );
  assert.equal(p.storage, 0);
  assert.ok(p.selections.every((s) => s === 'role'));
});
test('HTTP logout POST invokes actual revocation; wallet authorization stays principal-only; profile endpoints hydrate explicitly', async () => {
  const { NestFactory } = require('@nestjs/core');
  const { AppModule } = require('../dist/app.module');
  const { WalletModel } = require('../dist/models/wallet.model');
  const p = provider();
  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api');
  let hydrations = 0;
  const model = app.get(UserModel);
  model.findByToken = async () => {
    hydrations++;
    return {
      id,
      name: 'Synthetic Owner',
      role: 'user',
      aal: 'aal2',
      avatarUrl: null,
      email: 'synthetic@example.invalid',
    };
  };
  app.get(WalletModel).getWallet = async (owner) => {
    assert.equal(owner, id);
    return { ledgerBalance: '100000.00' };
  };
  try {
    await app.listen(0, '127.0.0.1');
    const base = `http://127.0.0.1:${app.getHttpServer().address().port}/api`,
      headers = { Authorization: 'Bearer owner-access' };
    const wallet = await fetch(base + '/wallet', { headers });
    assert.equal(wallet.status, 200);
    assert.equal(hydrations, 0);
    assert.equal(p.storage, 0);
    const logout = await fetch(base + '/auth/logout', {
      method: 'POST',
      headers,
    });
    assert.equal(logout.status, 201);
    assert.match((await logout.json()).message, /Session revoked/);
    assert.deepEqual(p.revocations, [
      { token: 'owner-access', scope: 'local' },
    ]);
    assert.equal(hydrations, 0);
    assert.equal((await fetch(base + '/auth/logout', { headers })).status, 404);
    for (const path of ['/profile', '/auth/me']) {
      const response = await fetch(base + path, { headers });
      assert.equal(response.status, 200);
      assert.equal((await response.json()).name, 'Synthetic Owner');
    }
    assert.equal(hydrations, 2);
  } finally {
    await app.close();
  }
});
test('provider revocation failures retain existing backend status/message contract', async () => {
  const p = provider({ revokeError: true });
  await assert.rejects(new UserModel().logout('owner-access'), { status: 400 });
  assert.equal(p.revocations.length, 1);
});
