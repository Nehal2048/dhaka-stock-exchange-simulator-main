require('reflect-metadata');
const { test } = require('node:test'),
  assert = require('node:assert/strict');
const config = require('../dist/config');
const {
  WalletAccessOperations,
} = require('../dist/models/user/wallet-access.operations');
const owner = '11111111-1111-4111-8111-111111111111',
  factorId = '22222222-2222-4222-8222-222222222222';
function fixture(options = {}) {
  const calls = [];
  const factor = {
    id: factorId,
    factor_type: 'totp',
    status: options.unverified ? 'unverified' : 'verified',
    friendly_name: 'Microsoft Authenticator',
  };
  config.supabase = () => ({
    auth: {
      getUser: async (token) => {
        calls.push(['user', token]);
        return {
          data: {
            user: {
              id: options.otherOwner ? 'other' : owner,
              factors: options.noFactors ? [] : [factor],
            },
          },
          error: options.expired ? { status: 401 } : null,
        };
      },
      getClaims: async (token) => {
        calls.push(['claims', token]);
        return {
          data: {
            claims: {
              sub: options.otherClaim ? 'other' : owner,
              aal: options.aal || 'aal1',
            },
          },
          error: options.claimsError ? {} : null,
        };
      },
      mfa: {
        getAuthenticatorAssuranceLevel: async (token) => {
          calls.push(['assurance', token]);
          return {
            data: {
              currentLevel: options.assurance || options.aal || 'aal1',
              nextLevel:
                options.nextLevel ??
                (options.noFactors || options.unverified ? 'aal1' : 'aal2'),
              currentAuthenticationMethods: [{ method: 'totp', timestamp: 1 }],
            },
            error: options.providerError ? {} : null,
          };
        },
      },
    },
  });
  return {
    calls,
    run: () =>
      new WalletAccessOperations().inspect('verified-owner-jwt', {
        id: owner,
        role: options.role || 'user',
      }),
  };
}
test('verified TOTP requires AAL2; browser AAL/user/factor claims cannot authorize wallet', async () => {
  const f = fixture();
  const access = await f.run();
  assert.equal(access.allowed, false);
  assert.equal(access.requiresMfa, true);
  assert.equal(access.enrollmentRequired, false);
  assert.deepEqual(access.factors, [
    { id: factorId, friendlyName: 'Microsoft Authenticator' },
  ]);
  assert.ok(f.calls.every((c) => c[1] === 'verified-owner-jwt'));
});
test('AAL2 wallet access has no ten-minute removal freshness requirement', async () => {
  const result = await fixture({ aal: 'aal2' }).run();
  assert.equal(result.allowed, true);
  assert.equal(result.requiresMfa, false);
});
test('ordinary users with no verified TOTP keep optional MFA', async () => {
  const previous = process.env.MFA_REQUIRED;
  delete process.env.MFA_REQUIRED;
  try {
    for (const options of [{ noFactors: true }, { unverified: true }])
      assert.equal((await fixture(options).run()).allowed, true);
  } finally {
    if (previous === undefined) delete process.env.MFA_REQUIRED;
    else process.env.MFA_REQUIRED = previous;
  }
});
test('administrator and approved mandatory-MFA policy cannot opt out', async () => {
  assert.equal(
    (await fixture({ role: 'admin', noFactors: true }).run())
      .enrollmentRequired,
    true,
  );
  const previous = process.env.MFA_REQUIRED;
  process.env.MFA_REQUIRED = 'true';
  try {
    assert.equal((await fixture({ noFactors: true }).run()).allowed, false);
  } finally {
    if (previous === undefined) delete process.env.MFA_REQUIRED;
    else process.env.MFA_REQUIRED = previous;
  }
});
test('expired, mismatched-owner, invalid claims and inconsistent assurance fail closed', async () => {
  for (const options of [
    { expired: true },
    { otherOwner: true },
    { otherClaim: true },
    { claimsError: true },
    { aal: 'invalid' },
    { assurance: 'aal2' },
  ])
    await assert.rejects(fixture(options).run(), { code: 'unauthenticated' });
  await assert.rejects(fixture({ providerError: true }).run(), { code: 'unavailable' });
});
test('HTTP wallet guard protects balance, history, deposits and withdrawals before data/RPC access', async () => {
  const { NestFactory } = require('@nestjs/core'),
    { ValidationPipe } = require('@nestjs/common');
  const { AppModule } = require('../dist/app.module'),
    { UserModel } = require('../dist/models/user.model'),
    { WalletModel } = require('../dist/models/wallet.model');
  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
  app.get(UserModel).resolveIdentity = async (token) =>
    token === 'expired' ? null : { id: owner, role: 'user', aal: 'aal2' };
  config.supabase = () => ({
    auth: {
      getUser: async (token) => ({
        data: {
          user: {
            id: owner,
            factors:
              token === 'optional'
                ? []
                : [{ id: factorId, factor_type: 'totp', status: 'verified' }],
          },
        },
        error: null,
      }),
      getClaims: async (token) => ({
        data: {
          claims: { sub: owner, aal: token === 'elevated' ? 'aal2' : 'aal1' },
        },
        error: null,
      }),
      mfa: {
        getAuthenticatorAssuranceLevel: async (token) => ({
          data: {
            currentLevel: token === 'elevated' ? 'aal2' : 'aal1',
            nextLevel: token === 'optional' ? 'aal1' : 'aal2',
          },
          error: null,
        }),
      },
    },
  });
  let operations = 0;
  const wallet = app.get(WalletModel);
  for (const method of ['getWallet', 'getCashHistory', 'deposit', 'withdraw'])
    wallet[method] = async (id) => {
      operations++;
      assert.equal(id, owner);
      return { fixture: true };
    };
  try {
    await app.listen(0, '127.0.0.1');
    const base = `http://127.0.0.1:${app.getHttpServer().address().port}/api/wallet`;
    const request = (suffix, token) =>
      fetch(base + suffix, {
        method:
          suffix === '/deposit' || suffix === '/withdraw' ? 'POST' : 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
        },
        ...(suffix === '/deposit' || suffix === '/withdraw'
          ? {
              body: JSON.stringify({
                amount: '1',
                idempotencyKey: 'mfa-http-key',
                aal: 'aal2',
                userId: 'victim',
                factorId,
              }),
            }
          : {}),
      });
    for (const suffix of ['', '/history', '/deposit', '/withdraw']) {
      assert.equal((await request(suffix)).status, 401);
      assert.equal((await request(suffix, 'expired')).status, 401);
      const response = await request(suffix, 'password-login');
      assert.equal(response.status, 403);
      assert.match((await response.json()).message, /WALLET_MFA_REQUIRED/);
    }
    assert.equal(operations, 0);
    const status = await request('/access', 'password-login');
    assert.equal(status.status, 200);
    assert.equal(status.headers.get('cache-control'), 'private, no-store');
    const access = await status.json();
    assert.equal(access.allowed, false);
    assert.equal(access.factors[0].id, factorId);
    assert.equal('balance' in access, false);
    for (const token of ['elevated', 'optional'])
      for (const suffix of ['', '/history', '/deposit', '/withdraw']) {
        const response = await request(suffix, token);
        assert.equal(
          response.status,
          suffix.startsWith('/deposit') || suffix.startsWith('/withdraw')
            ? 201
            : 200,
        );
        assert.equal(
          response.headers.get('cache-control'),
          'private, no-store',
        );
      }
    assert.equal(operations, 8);
    assert.equal((await request('/history', 'password-login')).status, 403);
    assert.equal(operations, 8);
  } finally {
    await app.close();
  }
});

test('Supabase next-level signal closes an enrollment race before wallet authorization', async () => {
  const result = await fixture({ noFactors: true, nextLevel: 'aal2' }).run();
  assert.equal(result.allowed, false);
});
