require('reflect-metadata');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Module, ValidationPipe } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const config = require('../dist/config');
const { UserModel } = require('../dist/models/user.model');
const { AuthGuard } = require('../dist/auth.guard');
const { RolesGuard } = require('../dist/roles.guard');
const { CompetitionModel } = require('../dist/models/competition.model');
const { CompetitionController, AdminCompetitionController } = require('../dist/controllers/competition.controller');

test('competition HTTP uses verified identity and AAL2, validates input, and maps safe conflicts', async () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const actor = '22222222-2222-4222-8222-222222222222';
  let role = 'user', aal = 'aal1', fail = false;
  const calls = [];
  const original = config.supabase;
  config.supabase = () => ({ rpc: async (name, args) => {
    calls.push({ name, args });
    if (fail) return { data: null, error: { code: '23514', message: 'internal' } };
    return { data: name.endsWith('write') ? id : [{ id }] };
  } });
  class Fixture {}
  Module({ controllers: [CompetitionController, AdminCompetitionController],
    providers: [AuthGuard, RolesGuard, CompetitionModel,
      { provide: UserModel, useValue: { resolveIdentity: async token => token === 'fixture' ? { id: actor, role, aal } : null } }] })(Fixture);
  let app;
  try {
    app = await NestFactory.create(Fixture, { logger:false });
    app.useGlobalPipes(new ValidationPipe({ whitelist:true }));
    await app.listen(0, '127.0.0.1');
    const base = 'http://127.0.0.1:' + app.getHttpServer().address().port;
    const get = (route, auth = true) => fetch(base + route, { headers: auth ? { Authorization:'Bearer fixture' } : {} });
    const post = (route, data) => fetch(base + route, { method:'POST',
      headers:{ Authorization:'Bearer fixture', 'Content-Type':'application/json' }, body:JSON.stringify(data) });
    assert.equal((await get('/competitions',false)).status,401);
    assert.equal((await get('/admin/competitions')).status,403);
    role='admin';
    assert.equal((await get('/admin/competitions')).status,403);
    aal='aal2';
    assert.equal((await get('/admin/competitions?limit=101')).status,400);
    const list=await get('/admin/competitions');
    assert.equal(list.status,200);
    assert.equal(list.headers.get('cache-control'),'private, no-store');
    assert.equal(calls.at(-1).args.p_admin,true);
    assert.equal((await post('/admin/competitions',{name:'x',rules:'y',startsAt:'invalid'})).status,400);
    role='user';
    assert.equal((await post('/competitions/'+id+'/join',{userId:'spoof'})).status,201);
    assert.equal(calls.at(-1).args.p_actor,actor);
    fail=true;
    const conflict=await post('/competitions/'+id+'/join',{});
    assert.equal(conflict.status,409);
    assert.doesNotMatch(await conflict.text(),/internal/);
  } finally {
    if (app) await app.close();
    config.supabase=original;
  }
});
