require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { UserModel } = require('../dist/models/user.model');
test('MFA status reads factors and assurance from the authenticated session', async () => {
  const m = new UserModel();
  m.session = async (a, r) => {
    assert.equal(a, 'test-access');
    assert.equal(r, 'test-refresh');
    return {
      auth: {
        mfa: {
          listFactors: async () => ({
            data: { totp: [{ id: 'test-factor', status: 'verified' }] },
            error: null,
          }),
          getAuthenticatorAssuranceLevel: async () => ({
            data: { currentLevel: 'aal1', nextLevel: 'aal2' },
          }),
        },
      },
    };
  };
  const result = await m.security('test-access', 'test-refresh', 'status');
  assert.equal(result.factors[0].status, 'verified');
  assert.equal(result.assurance.nextLevel, 'aal2');
});
test('MFA enrollment reuses the authenticated TOTP API', async () => {
  const m = new UserModel();
  m.session = async () => ({
    auth: {
      mfa: {
        enroll: async (options) => {
          assert.equal(options.factorType, 'totp');
          return {
            data: {
              id: 'new-test-factor',
              totp: { secret: 'synthetic-unit-test-only' },
            },
            error: null,
          };
        },
      },
    },
  });
  const r = await m.security('test-access', 'test-refresh', 'enroll');
  assert.equal(r.id, 'new-test-factor');
});
test('MFA verification uses selected factor and returns refreshed session', async () => {
  const m = new UserModel();
  m.session = async () => ({
    auth: {
      mfa: {
        challengeAndVerify: async (input) => {
          assert.deepEqual(input, { factorId: 'test-factor', code: '123456' });
          return {
            data: {
              access_token: 'test-next-access',
              refresh_token: 'test-next-refresh',
            },
            error: null,
          };
        },
      },
    },
  });
  assert.deepEqual(
    await m.security(
      'test-access',
      'test-refresh',
      'verify',
      'test-factor',
      '123456',
    ),
    { accessToken: 'test-next-access', refreshToken: 'test-next-refresh' },
  );
});
test('MFA invalid actions and verification failures are rejected without exposing provider errors', async () => {
  const m = new UserModel();
  m.session = async () => ({
    auth: {
      mfa: {
        challengeAndVerify: async () => ({
          data: null,
          error: { message: 'private-provider-detail' },
        }),
      },
    },
  });
  await assert.rejects(
    m.security('a', 'r', 'remove', 'factor', '123456'),
    /Select a factor/,
  );
  await assert.rejects(
    m.security('a', 'r', 'verify', 'factor', '123456'),
    /Authenticator verification failed/,
  );
});
