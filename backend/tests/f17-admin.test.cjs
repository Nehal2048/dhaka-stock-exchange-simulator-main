require('reflect-metadata');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Module, ValidationPipe } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const config = require('../dist/config');
const { AdminController } = require('../dist/controllers/admin.controller');
const { AuthController } = require('../dist/controllers/auth.controller');
const { AdminModel } = require('../dist/models/admin.model');
const { UserModel } = require('../dist/models/user.model');
const { MarketSyncModel } = require('../dist/models/market-sync.model');
const { CommentModel } = require('../dist/models/comment.model');
const { AuthGuard } = require('../dist/auth.guard');
const { RolesGuard } = require('../dist/roles.guard');

const admin = '11111111-1111-4111-8111-111111111111';
const target = '22222222-2222-4222-8222-222222222222';
const requestId = '33333333-3333-4333-8333-333333333333';
const recent = '2026-12-18T12:01:03.000001+00:00';
const profile = () => ({ role: 'admin', suspended: false, suspended_until: null });
const tokens = { access_token: 'actor', refresh_token: 'refresh' };
const account = (id) => ({
  id, name: 'Fixture Account', email: 'fixture@example.invalid', role: 'user',
  suspended: false, accountStatus: 'active', timeoutUntil: null,
  commentsRestricted: false, commentsRestrictedAt: null, createdAt: recent,
  lastSignInAt: null, cashBalance: '100000.00',
});
const overview = {
  users: 2100, admins: 2, active: 2099, suspended: 1, newThisWeek: 42,
  tradesToday: 1020, totalCash: '200000000.99',
};

async function withApp(run) {
  const state = { profile: profile(), aal: 'aal2', calls: [], revocations: [], capital: 100000, configurable: true, lookups: 0 };
  config.supabase = () => ({
    auth: {
      getUser: async (token) => state.providerError
        ? { data: { user: null }, error: { status: 503, message: 'internal provider detail' } }
        : { data: { user: token === 'actor' ? { id: admin, user_metadata: { role: 'admin' } } : null }, error: null },
      getClaims: async () => ({ data: { claims: { sub: admin, aal: state.aal } }, error: null }),
      signUp: async () => ({ data: { session: state.signupSession ?? null }, error: null }),
      signInWithPassword: async () => ({ data: { session: tokens }, error: null }),
      refreshSession: async () => ({ data: { session: tokens }, error: null }),
      resetPasswordForEmail: async () => ({ error: null }),
      setSession: async () => ({ data: { user: { id: admin } }, error: null }),
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { nextLevel: 'aal2', currentLevel: state.aal } }) },
      updateUser: async (patch) => { state.passwordChanged = Boolean(patch.password); return { error: null }; },
      admin: { signOut: async (token, scope) => { state.revocations.push({ token, scope }); return { error: null }; } },
    },
    from(table) {
      assert.equal(table, 'profiles');
      return {
        select(columns) {
          assert.equal(columns, 'role,suspended,suspended_until');
          return { eq(column, id) {
            assert.equal(column, 'id');
            assert.equal(id, admin);
            return { maybeSingle: async () => {
              state.lookups++;
              return { data: state.profile, error: state.lookupError };
            } };
          } };
        },
      };
    },
    async rpc(name, args) {
      state.calls.push({ name, args });
      if (state.rpcError?.name === name) return { data: null, error: state.rpcError };
      if (name === 'f17_admin_overview') return { data: overview };
      if (name === 'f17_admin_users') {
        return { data: args.p_target ? [account(args.p_target)] : args.p_before_id ? [] : [account(admin), account(target)] };
      }
      if (name === 'f17_admin_audit') return { data: [{ id: '2', action: 'ban' }, { id: '1', action: 'unban' }] };
      if (name === 'f17_remove_timeout') return { data: {} };
      if (name === 'f17_moderate') return { data: { role: 'user' } };
      if (name === 'f17_admin_settings') {
        return { data: { configurable: state.configurable, startingCapital: state.configurable ? state.capital : null } };
      }
      if (name === 'f17_set_starting_capital') {
        state.capital = args.p_amount;
        return { data: state.capital };
      }
      throw Error('Unexpected RPC');
    },
  });
  class FixtureModule {}
  Module({
    controllers: [AdminController, AuthController],
    providers: [AdminModel, UserModel, AuthGuard, RolesGuard,
      { provide: MarketSyncModel, useValue: { lastSuccessfulSync: async () => recent } }],
  })(FixtureModule);
  const app = await NestFactory.create(FixtureModule, { logger: false });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
  app.setGlobalPrefix('api');
  app.get(UserModel).findByToken = async () => ({ id: admin, name: 'Synthetic Owner' });
  try {
    await app.listen(0, '127.0.0.1');
    const base = 'http://127.0.0.1:' + app.getHttpServer().address().port + '/api';
    async function request(path, { method = 'GET', token = 'actor', body } = {}) {
      const headers = token ? { Authorization: 'Bearer ' + token } : {};
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
      const data = await response.json();
      return { status: response.status, data, cache: response.headers.get('cache-control') };
    }
    await run(state, request);
  } finally {
    await app.close();
  }
}

test('F17 requires fresh administrator role and verified AAL2', () => withApp(async (state, request) => {
  assert.equal((await request('/admin/overview', { token: null })).status, 401);
  state.profile.role = 'user';
  assert.equal((await request('/admin/overview')).status, 403);
  state.profile.role = 'admin';
  state.aal = 'aal1';
  assert.equal((await request('/admin/overview')).status, 403);
  state.aal = 'aal2';
  const accepted = await request('/admin/overview');
  assert.deepEqual(accepted.data, { ...overview, lastSync: recent, configurable: true, startingCapital: 100000,
    recentActivity: [{ id: '2', action: 'ban' }, { id: '1', action: 'unban' }] });
  assert.equal(accepted.cache, 'private, no-store');
  state.profile.suspended = true;
  assert.equal((await request('/admin/overview')).status, 403);
  state.profile = { ...profile(), role: 'user' };
  assert.equal((await request('/admin/overview')).status, 403);
  assert.deepEqual(state.calls.map(call => call.name), ['f17_admin_overview', 'f17_admin_settings', 'f17_admin_audit']);
}));

test('existing access token, login and refresh all enforce current account state', () => withApp(async (state, request) => {
  const login = { method: 'POST', body: { email: 'fixture@example.invalid', password: 'fixture-pass' } };
  const refresh = { method: 'POST', body: { refreshToken: 'refresh' } };
  for (const restrictions of [{ suspended: true }, { suspended_until: '2099-01-01T00:00:00Z' }]) {
    state.profile = { ...profile(), ...restrictions };
    assert.equal((await request('/auth/me')).status, 403);
    assert.equal((await request('/auth/login', login)).status, 403);
    assert.equal((await request('/auth/refresh', refresh)).status, 403);
  }
  state.profile = { ...profile(), suspended_until: '2001-01-01T00:00:00Z' };
  assert.equal((await request('/auth/me')).status, 200);
  assert.deepEqual((await request('/auth/login', login)).data, { accessToken: 'actor', refreshToken: 'refresh' });
  assert.equal((await request('/auth/refresh', refresh)).status, 201);
  const signup = { method: 'POST', body: {
    name: 'Fixture Account', email: 'fixture@example.invalid', phone: '01712345678', password: 'fixture-pass',
  } };
  assert.deepEqual((await request('/auth/signup', signup)).data, { accessToken: null, refreshToken: null });
  state.signupSession = tokens;
  assert.deepEqual((await request('/auth/signup', signup)).data, { accessToken: 'actor', refreshToken: 'refresh' });
  state.profile.suspended = true;
  assert.equal((await request('/auth/signup', signup)).status, 403);
  state.profile = null;
  assert.equal((await request('/auth/me')).status, 503);
  state.lookupError = { message: 'internal database detail' };
  assert.equal((await request('/auth/login', login)).status, 503);
  state.providerError = true;
  const unavailable = await request('/auth/me');
  assert.equal(unavailable.status, 503);
  assert.doesNotMatch(JSON.stringify(unavailable.data), /internal/);
}));

test('restricted users can revoke their own session and complete verified password recovery', () => withApp(async (state, request) => {
  state.profile.suspended = true;
  assert.equal((await request('/auth/logout', { method: 'POST', token: 'invalid' })).status, 401);
  assert.equal((await request('/auth/logout', { method: 'POST' })).status, 201);
  assert.deepEqual(state.revocations, [{ token: 'actor', scope: 'local' }]);
  assert.equal(state.lookups, 0);
  const reset = { method: 'POST', body: { accessToken: 'actor', refreshToken: 'refresh', password: 'fixture-pass' } };
  state.aal = 'aal1';
  assert.equal((await request('/auth/reset-password', reset)).status, 403);
  state.aal = 'aal2';
  assert.equal((await request('/auth/reset-password', reset)).status, 201);
  assert.equal(state.passwordChanged, true);
  assert.equal((await request('/auth/me')).status, 403);
}));

test('user list uses bounded literal search, a query-bound cursor and allowlisted SQL fields', () => withApp(async (state, request) => {
  const first = await request('/admin/users?limit=1&q=' + encodeURIComponent(' %_) '));
  assert.equal(first.status, 200);
  assert.deepEqual(first.data.items, [account(admin)]);
  assert.equal(first.cache, 'private, no-store');
  const cursor = first.data.nextCursor;
  const second = await request('/admin/users?limit=1&q=' + encodeURIComponent('%_)') + '&cursor=' + cursor);
  assert.deepEqual(second.data, { items: [], nextCursor: null });
  assert.deepEqual(state.calls.map((call) => call.args), [
    { p_actor: admin, p_query: '%_)', p_limit: 1, p_before_created_at: null, p_before_id: null, p_target: null, p_status: null },
    { p_actor: admin, p_query: '%_)', p_limit: 1, p_before_created_at: recent, p_before_id: admin, p_target: null, p_status: null },
  ]);
  for (const filter of ['limit=0', 'limit=101', 'limit=1&limit=2', 'cursor=bad!', 'q=other&cursor=' + cursor, 'q=%00']) {
    assert.equal((await request('/admin/users?' + filter)).status, 400);
  }
  assert.equal(state.calls.length, 2);
}));

test('moderation maps only validated changes to the exact audited RPC', () => withApp(async (state, request) => {
  const path = '/admin/users/' + target;
  for (const action of ['ban', 'unban', 'timeout', 'restore_account', 'restrict_comments', 'restore_comments']) {
    const expiresAt = action === 'timeout' ? '2099-01-01T00:00:00Z' : undefined;
    const response = await request(path + '/moderation', { method: 'POST', body: { action, expiresAt, reason: ' Test ', requestId } });
    assert.equal(response.status, 200);
    assert.deepEqual(state.calls.at(-2), { name: 'f17_moderate', args: {
      p_actor: admin, p_target: target, p_action: action, p_reason: 'Test',
      p_request_id: requestId, p_until: expiresAt ?? null, p_role: null,
    } });
  }
  for (const change of [{ suspended: true }, { suspended: false }]) {
    const response = await request(path, { method: 'PATCH', body: { ...change, reason: 'test' } });
    assert.equal(response.status, 200);
    assert.equal(state.calls.at(-2).args.p_action, change.suspended ? 'ban' : 'unban');
  }
  for (const body of [
    { action: 'timeout', reason: 'test' },
    { action: 'timeout', reason: 'test', expiresAt: '2001-01-01T00:00:00Z' },
    { action: 'ban', reason: 'test', expiresAt: '2099-01-01T00:00:00Z' },
    { action: 'ban', reason: 'test', role: 'admin' },
    { action: 'ban', reason: ' ' },
  ]) assert.equal((await request(path + '/moderation', { method: 'POST', body })).status, 400);
  assert.equal((await request(path, { method: 'PATCH', body: { role: 'admin', suspended: false, reason: 'test' } })).status, 400);
  for (const [code, status] of [['42501', 403], ['23514', 409], ['23505', 409], ['P0002', 404], ['42P01', 503]]) {
    state.rpcError = { name: 'f17_moderate', code, message: 'internal SQL detail' };
    const response = await request('/admin/users/' + admin, { method: 'PATCH', body: { suspended: true, reason: 'test' } });
    assert.equal(response.status, status);
    assert.doesNotMatch(JSON.stringify(response.data), /internal/);
  }
}));

test('settings use the audited RPC and hide the retained amount when rollback disables allocation', () => withApp(async (state, request) => {
  assert.deepEqual((await request('/admin/settings')).data, { configurable: true, startingCapital: 100000 });
  const path = '/admin/settings';
  for (const value of [999, '200000', 100000001, 200000.001, null]) {
    assert.equal((await request(path, { method: 'PUT', body: { startingCapital: value } })).status, 400);
  }
  state.aal = 'aal1';
  assert.equal((await request(path, { method: 'PUT', body: { startingCapital: 200000 } })).status, 403);
  state.aal = 'aal2';
  const changed = await request(path, { method: 'PUT', body: { startingCapital: 200000, reason: 'Fixture change', requestId } });
  assert.equal(changed.cache, 'private, no-store');
  assert.deepEqual(changed.data, { configurable: true, startingCapital: 200000 });
  assert.deepEqual(state.calls.find((call) => call.name === 'f17_set_starting_capital').args, {
    p_actor: admin, p_amount: 200000, p_reason: 'Fixture change', p_request_id: requestId,
  });
  state.configurable = false;
  assert.deepEqual((await request(path)).data, { configurable: false, startingCapital: null });
  assert.equal((await request(path, { method: 'PUT', body: { startingCapital: 120000 } })).status, 409);
  assert.equal(state.calls.filter((call) => call.name === 'f17_set_starting_capital').length, 1);
  state.rpcError = { name: 'f17_admin_settings', code: 'P0002' };
  assert.equal((await request(path)).status, 503);
}));

test('database comment denial maps to 403, and the owner can still delete', async () => {
  let deleted = false;
  const builder = {
    insert() { return this; },
    update() { return this; },
    eq() { return this; },
    select(fields) {
      return { eq: () => ({ single: async () => ({ data: { user_id: target } }) }),
        single: async () => ({ error: { code: '42501' } }) };
    },
    delete() { deleted = true; return { eq: async () => ({ error: null }) }; },
  };
  config.supabase = () => ({ from: () => builder });
  const comments = new CommentModel();
  await assert.rejects(comments.create(target, 'GP', 'fixture'), { status: 403 });
  await assert.rejects(comments.edit(target, 1, 'fixture'), { status: 403 });
  await comments.delete({ id: target, role: 'user' }, 1);
  assert.equal(deleted, true);
});


test('F17 reuses the read-only latest successful F7 synchronization lookup', async () => {
  const calls = [];
  const use = (method, ...args) => { calls.push([method, ...args]); return request; };
  const request = {
    select: (...args) => use('select', ...args),
    eq: (...args) => use('eq', ...args),
    not: (...args) => use('not', ...args),
    order: (...args) => use('order', ...args),
    limit: (...args) => use('limit', ...args),
    maybeSingle: async () => ({ data: { finished_at: recent }, error: null }),
  };
  config.supabase = () => ({ from: (table) => use('from', table) });
  const market = new MarketSyncModel();
  assert.equal(await market.lastSuccessfulSync(), recent);
  assert.deepEqual(calls, [
    ['from', 'market_syncs'], ['select', 'finished_at'], ['eq', 'status', 'success'],
    ['not', 'finished_at', 'is', null], ['order', 'finished_at', { ascending: false }], ['limit', 1],
  ]);
});


test('dashboard filters, details, audit paging and timeout removal stay admin-only', () => withApp(async (state, request) => {
  const first = await request('/admin/users?limit=1&status=banned');
  assert.equal(first.status, 200);
  assert.equal(state.calls.at(-1).args.p_status, 'banned');
  assert.equal((await request('/admin/users?status=active&cursor=' + first.data.nextCursor)).status, 400);
  assert.equal((await request('/admin/users?status=invalid')).status, 400);
  assert.equal((await request('/admin/users/not-a-uuid')).status, 400);
  assert.deepEqual((await request('/admin/users/' + target)).data, account(target));
  const audit = await request('/admin/audit?limit=1');
  assert.deepEqual(audit.data, { items: [{ id: '2', action: 'ban' }], nextCursor: '2' });
  assert.equal(audit.cache, 'private, no-store');
  await request('/admin/audit?cursor=2');
  assert.equal(state.calls.at(-1).args.p_before_id, '2');
  assert.equal((await request('/admin/audit?cursor=9223372036854775808')).status, 400);
  state.aal = 'aal1';
  assert.equal((await request('/admin/audit')).status, 403);
  state.aal = 'aal2';
  const path = '/admin/users/' + target;
  assert.equal((await request(path, { method: 'PATCH', body: { role: 'admin', reason: 'test' } })).status, 400);
  assert.equal((await request(path + '/moderation', { method: 'POST',
    body: { action: 'remove_timeout', reason: 'reviewed', requestId } })).status, 200);
  assert.deepEqual(state.calls.at(-2), { name: 'f17_remove_timeout',
    args: { p_actor: admin, p_target: target, p_reason: 'reviewed', p_request_id: requestId } });
}));
