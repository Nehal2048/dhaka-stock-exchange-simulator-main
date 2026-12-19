require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validate } = require('class-validator');
const config = require('../dist/config');
const { AuthGuard } = require('../dist/auth.guard');
const { RolesGuard } = require('../dist/roles.guard');
const { UserModel } = require('../dist/models/user.model');
const { WalletModel, decimal } = require('../dist/models/wallet.model');
const {
  WalletController,
  WalletAmountBody,
} = require('../dist/controllers/wallet.controller');
const { ProfileBody } = require('../dist/controllers/profile.controller');
const context = (request) => ({
  switchToHttp: () => ({ getRequest: () => request }),
  getHandler: () => handler,
  getClass: () => Object,
});
function handler() {}

test('auth denies absent, malformed and invalid bearer tokens', async () => {
  const guard = new AuthGuard({ resolveIdentity: async () => null });
  for (const authorization of [
    undefined,
    'Basic x',
    'Bearer bad',
    'Bearer x y',
  ])
    await assert.rejects(
      guard.canActivate(context({ headers: { authorization } })),
      /Please log in/,
    );
});
test('auth uses verified identity and passes the exact bearer token', async () => {
  const req = { headers: { authorization: 'Bearer verified' } };
  await new AuthGuard({
    resolveIdentity: async (token) => {
      assert.equal(token, 'verified');
      return { id: 'user-a' };
    },
  }).canActivate(context(req));
  assert.equal(req.user.id, 'user-a');
  assert.equal(req.accessToken, 'verified');
});
test('admin authorization rejects ordinary users and AAL1 administrators', () => {
  Reflect.defineMetadata('profile.roles', ['admin'], handler);
  const guard = new RolesGuard();
  for (const user of [
    null,
    { role: 'user', aal: 'aal2' },
    { role: 'admin', aal: 'aal1' },
  ])
    assert.throws(
      () => guard.canActivate(context({ user })),
      /administrator MFA/,
    );
  assert.equal(
    guard.canActivate(context({ user: { role: 'admin', aal: 'aal2' } })),
    true,
  );
});
test('profile DTO validates phone and lengths and strips role/identity fields', async () => {
  const body = Object.assign(new ProfileBody(), {
    name: 'Test',
    role: 'admin',
    id: 'other',
  });
  await validate(body, { whitelist: true });
  assert.equal(body.role, undefined);
  assert.equal(body.id, undefined);
  const invalid = Object.assign(new ProfileBody(), {
    phone: 'abc',
    firstName: 'a'.repeat(61),
  });
  assert.equal((await validate(invalid)).length, 2);
});
test('model allowlist excludes privilege changes and binds the authenticated user', async () => {
  let values, identity;
  config.supabase = () => ({
    from: (table) => {
      assert.equal(table, 'profiles');
      return {
        update: (fields) => {
          values = fields;
          return {
            eq: (column, id) => {
              identity = id;
              assert.equal(column, 'id');
              return {
                select: () => ({
                  maybeSingle: async () => ({ data: { id }, error: null }),
                }),
              };
            },
          };
        },
      };
    },
  });
  await new UserModel().updateProfile('user-a', {
    firstName: ' A ',
    lastName: ' B ',
    role: 'admin',
    id: 'user-b',
  });
  assert.equal(identity, 'user-a');
  assert.ok(Number.isFinite(Date.parse(values.updated_at)));
  const { updated_at, ...fields } = values;
  assert.deepEqual(fields, { first_name: 'A', last_name: 'B', name: 'A B' });
});
test('wallet table read binds identity, casts money before JSON, and includes reservations', async () => {
  config.supabase = () => ({
    from: (table) => {
      assert.equal(table, 'wallets');
      return {
        select: (selection) => {
          for (const column of [
            'ledger_balance',
            'available_balance',
            'reserved_balance',
          ])
            assert.ok(selection.includes(column + '::text'));
          return {
            eq: (column, id) => {
              assert.equal(column, 'user_id');
              assert.equal(id, 'user-a');
              return {
                maybeSingle: async () => ({
                  data: {
                    ledger_balance: '9007199254740993.01',
                    available_balance: '9007199254740983.01',
                    reserved_balance: '10.00',
                    updated_at: '2026-11-08',
                  },
                  error: null,
                }),
              };
            },
          };
        },
      };
    },
  });
  const result = await new WalletModel().getWallet('user-a');
  assert.equal(result.ledgerBalance, '9007199254740993.01');
  assert.equal(result.reservedBalance, '10.00');
  assert.throws(() => decimal(0.1), /Exact decimal/);
});

test('wallet controller ignores caller-supplied identities', async () => {
  let id;
  const controller = new WalletController({
    getWallet: async (userId) => {
      id = userId;
    },
  });
  await controller.getWallet({
    user: { id: 'user-a' },
    body: { userId: 'user-b' },
  });
  assert.equal(id, 'user-a');
});
test('trade settlement paths remain disabled', async () => {
  config.supabase = () => {
    throw new Error('No database write is allowed');
  };
  const wallet = new WalletModel();
  const results = await Promise.allSettled([
    wallet.debit('u', 1, 'trade'),
    wallet.credit('u', 1, 'trade'),
  ]);
  assert.ok(
    results.every(
      (r) => r.status === 'rejected' && /atomic SQL/.test(r.reason.message),
    ),
  );
});
test('avatar key validation forbids cross-user paths and arbitrary extensions', () => {
  const model = new UserModel();
  const id = '00000000-0000-0000-0000-000000000001';
  assert.ok(
    model.validAvatarPath(id, `${id}/12345678-1234-4123-8123-123456789abc.png`),
  );
  assert.equal(
    model.validAvatarPath(id, 'other/12345678-1234-4123-8123-123456789abc.png'),
    false,
  );
  assert.equal(model.validAvatarPath(id, `${id}/../../file.svg`), false);
});
test('password update cannot bypass enrolled MFA or invoke admin password update', async () => {
  const model = new UserModel();
  let updated = false;
  model.session = async () => ({
    auth: {
      mfa: {
        getAuthenticatorAssuranceLevel: async () => ({
          data: { nextLevel: 'aal2', currentLevel: 'aal1' },
          error: null,
        }),
      },
      updateUser: async () => {
        updated = true;
      },
    },
  });
  await assert.rejects(
    model.resetPassword('access', 'new-password', 'refresh'),
    /authenticator/,
  );
  assert.equal(updated, false);
});
test('password update uses authorized user API after MFA', async () => {
  const model = new UserModel();
  let password;
  model.session = async () => ({
    auth: {
      mfa: {
        getAuthenticatorAssuranceLevel: async () => ({
          data: { nextLevel: 'aal2', currentLevel: 'aal2' },
          error: null,
        }),
      },
      updateUser: async (data) => {
        password = data.password;
        return { error: null };
      },
    },
  });
  await model.resetPassword('access', 'new-password', 'refresh');
  assert.equal(password, 'new-password');
});

test('blank split-name fields preserve the legacy display name', async () => {
  let values;
  config.supabase = () => ({
    from: () => ({
      update: (fields) => {
        values = fields;
        return {
          eq: () => ({
            select: () => ({
              maybeSingle: async () => ({ data: { id: 'u' }, error: null }),
            }),
          }),
        };
      },
    }),
  });
  await new UserModel().updateProfile('u', {
    firstName: '',
    lastName: '',
    phone: '01712345678',
  });
  assert.equal('name' in values, false);
});

test('history preserves UUID reference, bigint ID and historical NULL idempotency key', async () => {
  const ref = '12345678-1234-4123-8123-123456789abc';
  config.supabase = () => ({
    from: (table) => {
      assert.equal(table, 'wallet_transactions');
      return {
        select: (selection) => {
          for (const projection of [
            'id::text',
            'amount::text',
            'balance_after::text',
            'reference_id',
            'idempotency_key',
          ])
            assert.ok(selection.includes(projection));
          return {
            eq: (column, id) => {
              assert.equal(column, 'user_id');
              assert.equal(id, 'user-a');
              const chain = {
                order: () => chain,
                limit: async (count) => {
                  assert.equal(count, 500);
                  return {
                    data: [
                      {
                        id: '9007199254740993',
                        reference_id: ref,
                        idempotency_key: null,
                        type: 'initial_capital',
                        amount: '100000.00',
                        balance_after: '100000.00',
                        note: null,
                        created_at: '2026-11-08',
                      },
                    ],
                    error: null,
                  };
                },
              };
              return chain;
            },
          };
        },
      };
    },
  });
  const [entry] = await new WalletModel().getCashHistory('user-a');
  assert.equal(entry.referenceId, ref);
  assert.equal(entry.id, '9007199254740993');
  assert.equal(entry.idempotencyKey, null);
});
test('new wallet requests require an explicit bounded idempotency key and valid decimal amount', async () => {
  for (const fields of [
    { amount: '1.00' },
    { amount: '1.00', idempotencyKey: '' },
    { amount: '-1.00', idempotencyKey: 'operation-1' },
    { amount: '0', idempotencyKey: 'operation-1' },
    { amount: '1.001', idempotencyKey: 'operation-1' },
    { amount: '1.00', idempotencyKey: 'a'.repeat(129) },
  ]) {
    assert.ok(
      (await validate(Object.assign(new WalletAmountBody(), fields))).length >
        0,
    );
  }
  assert.equal(
    (
      await validate(
        Object.assign(new WalletAmountBody(), {
          amount: '1.00',
          idempotencyKey: 'operation-1',
        }),
      )
    ).length,
    0,
  );
});
test('unavailable MFA assurance fails closed', async () => {
  const model = new UserModel();
  let updated = false;
  model.session = async () => ({
    auth: {
      mfa: {
        getAuthenticatorAssuranceLevel: async () => ({
          data: null,
          error: null,
        }),
      },
      updateUser: async () => {
        updated = true;
      },
    },
  });
  await assert.rejects(
    model.resetPassword('a', 'password', 'r'),
    /authenticator/,
  );
  assert.equal(updated, false);
});
test('session setup rejects an unexpected refreshed user identity', async () => {
  const model = new UserModel();
  model.resolveIdentity = async () => ({ id: 'user-a' });
  config.supabase = () => ({
    auth: {
      setSession: async () => ({
        data: { user: { id: 'user-b' } },
        error: null,
      }),
    },
  });
  await assert.rejects(model.session('access-a', 'refresh-b'), /Log in again/);
});
test('recovery email callback is /reset-password, separate from API endpoint', async () => {
  config.supabase = () => ({
    auth: {
      resetPasswordForEmail: async (email, options) => {
        assert.ok(options.redirectTo.endsWith('/reset-password'));
        assert.equal(
          options.redirectTo.includes('/auth/reset-password'),
          false,
        );
        return { error: null };
      },
    },
  });
  await new UserModel().sendPasswordReset('test@example.com');
});

test('avatar uploads refuse a public bucket even if the feature flag is enabled', async () => {
  const previous = process.env.PROFILE_AVATARS_ENABLED;
  process.env.PROFILE_AVATARS_ENABLED = 'true';
  try {
    config.supabase = () => ({
      storage: {
        getBucket: async () => ({ data: { public: true }, error: null }),
      },
    });
    const model = new UserModel();
    model.session = async () => {
      throw new Error('Must not upload');
    };
    await assert.rejects(
      model.avatar('a', 'r', 'aGVsbG8=', 'image/png'),
      /private profile-avatars bucket/,
    );
  } finally {
    if (previous === undefined) delete process.env.PROFILE_AVATARS_ENABLED;
    else process.env.PROFILE_AVATARS_ENABLED = previous;
  }
});
test('profile does not sign avatar display URLs from a public bucket', async () => {
  const previous = process.env.PROFILE_AVATARS_ENABLED;
  process.env.PROFILE_AVATARS_ENABLED = 'true';
  try {
    const id = '00000000-0000-0000-0000-000000000001';
    config.supabase = () => ({
      auth: {
        getUser: async () => ({
          data: { user: { id, email: 'test@example.com' } },
          error: null,
        }),
        getClaims: async () => ({
          data: { claims: { aal: 'aal1' } },
          error: null,
        }),
      },
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                avatar_path: id + '/12345678-1234-4123-8123-123456789abc.png',
              },
              error: null,
            }),
          }),
        }),
      }),
      storage: {
        getBucket: async () => ({ data: { public: true }, error: null }),
        from: () => {
          throw new Error('Must not sign public avatar');
        },
      },
    });
    assert.equal((await new UserModel().findByToken('access')).avatarUrl, null);
  } finally {
    if (previous === undefined) delete process.env.PROFILE_AVATARS_ENABLED;
    else process.env.PROFILE_AVATARS_ENABLED = previous;
  }
});
const {
  displayName,
  phoneNumber,
  profileFields,
  combineProfileNames,
} = require('../dist/models/user/profile-validation');
const { SignupBody } = require('../dist/controllers/auth.controller');

test('combined profile names accept 100 characters and reject 101 without a write', async () => {
  const good = profileFields({
    firstName: 'a'.repeat(60),
    lastName: 'b'.repeat(39),
  });
  combineProfileNames(good);
  assert.equal(good.name.length, 100);
  config.supabase = () => {
    throw new Error('No database call for invalid input');
  };
  await assert.rejects(
    new UserModel().updateProfile('u', {
      firstName: 'a'.repeat(60),
      lastName: 'b'.repeat(40),
    }),
    /100 characters/,
  );
});
test('nullable phone clears normalize to NULL; omission leaves phone untouched', async () => {
  for (const value of ['', '   ', null])
    assert.equal(profileFields({ phone: value }).phone, null);
  assert.equal(
    Object.hasOwn(profileFields({ location: 'Dhaka' }), 'phone'),
    false,
  );
  let saved;
  config.supabase = () => ({
    from: () => ({
      update: (fields) => {
        saved = fields;
        return {
          eq: () => ({
            select: () => ({
              maybeSingle: async () => ({ data: { id: 'u' }, error: null }),
            }),
          }),
        };
      },
    }),
  });
  await new UserModel().updateProfile('u', { phone: '' });
  assert.equal(saved.phone, null);
  assert.equal(phoneNumber(' 01712345678 '), '01712345678');
});
test('invalid/null profile text and nonobject bodies fail safely', () => {
  for (const body of [
    null,
    [],
    7,
    'text',
    { name: null },
    { firstName: null },
    { lastName: 12 },
    { location: {} },
    { phone: false },
    { name: '   ' },
    { name: 'a'.repeat(101) },
  ])
    assert.throws(() => profileFields(body), { code: 'invalidInput' });
  assert.equal(displayName('  Alice  '), 'Alice');
  assert.equal([...displayName('🙂'.repeat(100))].length, 100);
});
test('profile DTO rejects NULL text while allowing a nullable phone', async () => {
  for (const key of ['name', 'firstName', 'lastName', 'location'])
    assert.ok(
      (await validate(Object.assign(new ProfileBody(), { [key]: null })))
        .length > 0,
    );
  assert.equal(
    (await validate(Object.assign(new ProfileBody(), { phone: null }))).length,
    0,
  );
  assert.ok(
    (
      await validate(
        Object.assign(new SignupBody(), {
          name: 'a'.repeat(101),
          email: 'test@example.com',
          phone: '01712345678',
          password: 'test-password',
        }),
      )
    ).some((e) => e.property === 'name'),
  );
});
test('partial split-name updates validate against persisted other name', async () => {
  let saved;
  let reads = 0;
  config.supabase = () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => {
            reads++;
            return {
              data: { first_name: 'a'.repeat(60), last_name: 'b'.repeat(39) },
              error: null,
            };
          },
        }),
      }),
      update: (fields) => {
        saved = fields;
        return {
          eq: () => ({
            select: () => ({
              maybeSingle: async () => ({ data: { id: 'u' }, error: null }),
            }),
          }),
        };
      },
    }),
  });
  await new UserModel().updateProfile('u', { firstName: 'a'.repeat(60) });
  assert.equal(reads, 1);
  assert.equal(saved.name.length, 100);
  assert.equal(saved.last_name, 'b'.repeat(39));
  await assert.rejects(
    new UserModel().updateProfile('u', { lastName: 'b'.repeat(60) }),
    /100 characters/,
  );
});
test('signup invalid names/phone are rejected before Supabase Auth', async () => {
  config.supabase = () => {
    throw new Error('No Auth call for invalid input');
  };
  for (const name of [null, ' ', 'a'.repeat(101)])
    await assert.rejects(
      new UserModel().signUp(
        name,
        'test@example.com',
        '01712345678',
        'test-password',
      ),
      { code: 'invalidInput' },
    );
  await assert.rejects(
    new UserModel().signUp('Alice', 'test@example.com', '', 'test-password'),
    /Phone is required/,
  );
});

test('avatar endpoint owner signs only persisted owned path and returns no private fields', async () => {
  const before = process.env.PROFILE_AVATARS_ENABLED;
  process.env.PROFILE_AVATARS_ENABLED = 'true';
  const id = '00000000-0000-0000-0000-000000000001';
  const path = id + '/12345678-1234-4123-8123-123456789abc.png';
  try {
    config.supabase = () => ({
      from: (table) => {
        assert.equal(table, 'profiles');
        return {
          select: (selection) => {
            assert.equal(selection, 'avatar_path');
            return {
              eq: (column, target) => {
                assert.equal(column, 'id');
                assert.equal(target, id);
                return {
                  maybeSingle: async () => ({
                    data: { avatar_path: path },
                    error: null,
                  }),
                };
              },
            };
          },
        };
      },
      storage: {
        getBucket: async () => ({ data: { public: false }, error: null }),
        from: (bucket) => {
          assert.equal(bucket, 'profile-avatars');
          return {
            createSignedUrl: async (key, ttl) => {
              assert.equal(key, path);
              assert.equal(ttl, 300);
              return {
                data: { signedUrl: 'https://fixture.invalid/signed' },
                error: null,
              };
            },
          };
        },
      },
    });
    assert.deepEqual(await new UserModel().avatarForViewer(id, id), {
      avatarUrl: 'https://fixture.invalid/signed',
      expiresIn: 300,
    });
  } finally {
    if (before === undefined) delete process.env.PROFILE_AVATARS_ENABLED;
    else process.env.PROFILE_AVATARS_ENABLED = before;
  }
});
test('other authenticated avatar viewers are denied before profile lookup or signing', async () => {
  config.supabase = () => {
    throw new Error('No lookup or signing allowed');
  };
  await assert.rejects(new UserModel().avatarForViewer('viewer-b', 'owner-a'), {
    code: 'forbidden',
  });
});
test('avatar endpoint rejects a cross-user stored path and a public bucket', async () => {
  const before = process.env.PROFILE_AVATARS_ENABLED;
  process.env.PROFILE_AVATARS_ENABLED = 'true';
  try {
    config.supabase = () => ({
      storage: {
        getBucket: async () => ({ data: { public: true }, error: null }),
      },
    });
    await assert.rejects(new UserModel().avatarForViewer('a', 'a'), {
      code: 'unavailable',
    });
    config.supabase = () => ({
      storage: {
        getBucket: async () => ({ data: { public: false }, error: null }),
        from: () => {
          throw new Error('Must not sign');
        },
      },
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: { avatar_path: 'other/file.png' },
              error: null,
            }),
          }),
        }),
      }),
    });
    await assert.rejects(new UserModel().avatarForViewer('a', 'a'), {
      code: 'forbidden',
    });
  } finally {
    if (before === undefined) delete process.env.PROFILE_AVATARS_ENABLED;
    else process.env.PROFILE_AVATARS_ENABLED = before;
  }
});
test('anonymous HTTP request to avatar endpoint is denied by AuthGuard', async () => {
  const { NestFactory } = require('@nestjs/core');
  const { AppModule } = require('../dist/app.module');
  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api');
  try {
    await app.listen(0, '127.0.0.1');
    const address = app.getHttpServer().address();
    const response = await fetch(`http://127.0.0.1:${address.port}/api/profile/00000000-0000-0000-0000-000000000001/avatar`);
    assert.equal(response.status, 401);
    const data = await response.json();
    assert.equal(data.avatarUrl, undefined);
  } finally { await app.close(); }
});
