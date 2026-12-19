require('reflect-metadata');
const assert = require('node:assert/strict');
const { test, afterEach } = require('node:test');
const { performance } = require('node:perf_hooks');
const { ForbiddenException, Module } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const config = require('../dist/config');
const { AuthGuard } = require('../dist/auth.guard');
const { UserModel } = require('../dist/models/user.model');
const { PortfolioModel } = require('../dist/models/portfolio.model');
const { TradeModel } = require('../dist/models/trade.model');
const { LeaderboardModel } = require('../dist/models/leaderboard.model');
const { LeaderboardController } = require('../dist/controllers/leaderboard.controller');
const original = config.supabase;
afterEach(() => { config.supabase = original; });

const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12,'0');
const candidates = n => Array.from({ length:n }, (_, i) => ({
  id:id(i+1), name:'Trader '+(i+1), email:'private@example.test',
}));
function provider(rows, pageCap = 200) {
  const calls = [];
  config.supabase = () => ({ rpc: async (method, args) => {
    assert.equal(method,'f16_leaderboard_candidates');
    calls.push(args);
    return { data:rows.filter(row => args.p_after === null || row.id > args.p_after)
      .slice(0,Math.min(pageCap,args.p_limit)), error:null };
  } });
  return calls;
}
const valuation = (returnPct, realizedPnl, totalEquity, unrealizedPnl = 0) =>
  ({ returnPct, realizedPnl, unrealizedPnl, totalEquity, realizedPnlComplete:true });
const check = (expected, message) => error => (typeof expected === 'string' ? error.code === expected : error.getStatus() === expected) && error.message === message;

test('three independent sorts, positive/zero/negative, stable ties, viewer globally ranked and private', async () => {
  const rows = candidates(4);
  provider(rows);
  const data = [valuation(0,20,100),valuation(-4,-3,200),valuation(12,6,50,2),valuation(12,0,75)];
  const model = new LeaderboardModel({ getPortfolio: async (user,options) => {
    assert.deepEqual(options,{verifySource:true});
    return data[rows.findIndex(row => row.id === user)];
  } });
  const byReturn = await model.getLeaderboard(id(2),'returnPct',2);
  assert.deepEqual(byReturn.entries.map(row => [row.name,row.rank]),[['Trader 3',1],['Trader 4',1]]);
  assert.deepEqual(byReturn.me,{rank:4,name:'Trader 2',returnPct:-4,totalPnl:-3,portfolioValue:200,isMe:true});
  assert.equal(byReturn.meStatus,'ranked');
  assert.ok(!JSON.stringify(byReturn).includes('private@example.test'));
  assert.ok(!JSON.stringify(byReturn).includes(id(2)));
  const pnl = await model.getLeaderboard(id(3),'totalPnl',4);
  assert.deepEqual(pnl.entries.map(row => row.totalPnl),[20,8,0,-3]);
  assert.deepEqual(pnl.me,pnl.entries[1]);
  assert.equal(pnl.entries[1].isMe,true);
  const equity = await model.getLeaderboard(id(9),'portfolioValue',4);
  assert.deepEqual(equity.entries.map(row => row.portfolioValue),[200,100,75,50]);
  assert.equal(equity.meStatus,'ineligible');
  assert.equal(equity.me,null);
});

test('caps, full traversal, bounded concurrency and last-page winner on 1,205 synthetic users', async t => {
  const n = 1205;
  const calls = provider(candidates(n),137);
  let active=0, peak=0, reads=0;
  const model = new LeaderboardModel({ getPortfolio: async user => {
    ++reads;
    peak=Math.max(peak,++active);
    await new Promise(resolve => setImmediate(resolve));
    --active;
    const value = Number(user.slice(-12));
    return valuation(value,value,value);
  } });
  const start = performance.now();
  const result = await model.getLeaderboard(id(1),'returnPct',1);
  const elapsed = performance.now()-start;
  assert.equal(result.entries[0].name,'Trader 1205');
  assert.equal(result.me.rank,n);
  assert.equal(reads,n);
  assert.equal(peak,6);
  assert.equal(calls.length,10);
  assert.equal(new Set(calls.map(call => call.p_as_of)).size,1);
  t.diagnostic(JSON.stringify({ candidates:n,candidateRpcCalls:calls.length,
    portfolioCalls:reads,peakConcurrent:peak,elapsedMs:Number(elapsed.toFixed(2)) }));
});

test('empty population and candidate/provider/invalid valuation failures never return partial rankings', async () => {
  const model = new LeaderboardModel({getPortfolio: async () => valuation(NaN,0,0)});
  provider([]);
  assert.deepEqual((await model.getLeaderboard(id(1),'returnPct',50)).entries,[]);
  const error = check('unavailable','Leaderboard is temporarily unavailable');
  provider(candidates(1));
  await assert.rejects(model.getLeaderboard(id(1),'returnPct',50),error);
  const broken = new LeaderboardModel({getPortfolio: async () => { throw Error('Private wallet error'); }});
  await assert.rejects(broken.getLeaderboard(id(1),'returnPct',50),error);
  config.supabase = () => ({rpc:async () => ({error:{message:'private DB error'}})});
  await assert.rejects(model.getLeaderboard(id(1),'returnPct',50),error);
  config.supabase = () => ({rpc:async () => ({data:candidates(1)})});
  await assert.rejects(model.getLeaderboard(id(1),'returnPct',50),error);
});

test('actual Portfolio financial formulas and detectable sell truncation govern all three categories', async () => {
  const rows = candidates(1);
  let count=2;
  let counted=false;
  config.supabase = () => ({
    rpc:async (_method,args) => ({data:args.p_after ? [] : rows}),
    from:table => {
      assert.equal(table,'trades');
      const query = {
        select(_columns,options) { counted=options?.count === 'exact'; return query; },
        eq(key) { return key === 'user_id' ? query : Promise.resolve({
          data:[{realized_pnl:'12.50'},{realized_pnl:'-1.50'}], count:counted ? count : null,
        }); },
      };
      return query;
    },
  });
  const portfolio = new PortfolioModel({findByUser:async () => [
    {totalCost:40,marketValue:43,marginable:false},{totalCost:60,marketValue:null},
  ]},{getWallet:async () => ({ledgerBalance:'500.20'})});
  const original = await portfolio.getPortfolio(id(1));
  assert.ok(!('realizedPnlComplete' in original));
  const model = new LeaderboardModel(portfolio);
  const entry = (await model.getLeaderboard(id(1),'returnPct',1)).me;
  assert.equal(entry.returnPct,original.returnPct);
  assert.equal(entry.totalPnl,14);
  assert.equal(entry.portfolioValue,603.20);
  count=1001;
  for(const sort of ['returnPct','totalPnl']) {
    const result=await model.getLeaderboard(id(1),sort,1);
    assert.equal(result.status,'unavailable');
    assert.equal(result.dataQuality,'realizedPnlTruncated');
    assert.equal(result.meStatus,'unranked');
    assert.deepEqual(result.entries,[]);
  }
  const equity=await model.getLeaderboard(id(1),'portfolioValue',1);
  assert.equal(equity.status,'ready');
  assert.equal(equity.me.portfolioValue,603.20);
  assert.equal(equity.me.returnPct,null);
  assert.equal(equity.me.totalPnl,null);
  count=null;
  await assert.rejects(model.getLeaderboard(id(1),'portfolioValue',1),check('unavailable','Leaderboard is temporarily unavailable'));
});

test('verified holdings reads distinguish missing quotes, provider failure and capped rows', async () => {
  let holdingCount=1, quoteCount=0, quoteError=null;
  config.supabase = () => ({ from: table => ({
    select(_columns, options) {
      assert.equal(options.count,'exact');
      return {
        eq() { return this; },
        order() { return Promise.resolve({ data:[{symbol:'GP'}], count:holdingCount }); },
        in() { return Promise.resolve({ data:[], count:quoteCount, error:quoteError }); },
      };
    },
  }) });
  const trades=new TradeModel();
  assert.equal((await trades.findHoldings(id(1),undefined,true))[0].lastPrice,null);
  quoteError=new Error('provider error');
  await assert.rejects(trades.findHoldings(id(1),undefined,true),check(503,'Quotes are temporarily unavailable'));
  quoteError=null;
  quoteCount=2;
  await assert.rejects(trades.findHoldings(id(1),undefined,true),check(503,'Quotes are temporarily unavailable'));
  holdingCount=2;
  await assert.rejects(trades.findHoldings(id(1),undefined,true),check(503,'Holdings are temporarily unavailable'));
});

test('HTTP authentication, private caching, restricted account and strict query input', async () => {
  let args;
  class Fixture {}
  Module({ controllers:[LeaderboardController], providers:[AuthGuard,
    { provide:UserModel, useValue:{ resolveIdentity:async (token,checkAccess) => {
      assert.equal(checkAccess,true);
      if(token==='banned') throw new ForbiddenException();
      return token==='good' ? {id:id(1)} : null;
    } } },
    { provide:LeaderboardModel, useValue:{ getLeaderboard:(...input) => {args=input; return {entries:[]};} } },
  ] })(Fixture);
  const app=await NestFactory.create(Fixture,{logger:false});
  try {
    app.setGlobalPrefix('api');
    await app.listen(0,'127.0.0.1');
    const url='http://127.0.0.1:'+app.getHttpServer().address().port+'/api/leaderboard';
    const request=(query='',session='good') => fetch(url+query,{headers:session ? {Authorization:'Bearer '+session} : {}});
    assert.equal((await request('','')).status,401);
    assert.equal((await request('','banned')).status,403);
    for (const query of ['?sort=','?sort=other','?sort=returnPct&sort=totalPnl',
      '?limit=0','?limit=-1','?limit=201','?limit=1.1','?limit=01','?limit=100&limit=200','?limit=']) {
      assert.equal((await request(query)).status,400,query);
    }
    const response=await request();
    assert.equal(response.status,200);
    assert.equal(response.headers.get('cache-control'),'private, no-store');
    assert.deepEqual(args,[id(1),'returnPct',50]);
    assert.equal((await request('?sort=portfolioValue&limit=200&userId=spoof')).status,200);
    assert.deepEqual(args,[id(1),'portfolioValue',200]);
  } finally {await app.close();}
});
