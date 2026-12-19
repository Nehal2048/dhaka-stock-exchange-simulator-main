require('reflect-metadata');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Module, NotFoundException, ServiceUnavailableException, ValidationPipe } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const config = require('../dist/config');
const { WalletModel } = require('../dist/models/wallet.model');
const { UserModel } = require('../dist/models/user.model');
const { TradeModel } = require('../dist/models/trade.model');
const { PortfolioModel } = require('../dist/models/portfolio.model');
const { HoldingModel } = require('../dist/models/holding.model');
const { AccountSummaryModel } = require('../dist/models/account-summary.model');
const { PnlModel } = require('../dist/models/pnl.model');
const { PortfolioImportModel } = require('../dist/models/portfolio-import.model');
const { LeaderboardModel } = require('../dist/models/leaderboard.model');
const { WalletController } = require('../dist/controllers/wallet.controller');
const { TradeController } = require('../dist/controllers/trade.controller');
const { PortfolioController } = require('../dist/controllers/portfolio.controller');
const { AccountSummaryController } = require('../dist/controllers/account-summary.controller');
const { PnlController } = require('../dist/controllers/pnl.controller');
const { PortfolioImportController } = require('../dist/controllers/portfolio-import.controller');
const { LeaderboardController } = require('../dist/controllers/leaderboard.controller');

const owner = '00000000-0000-0000-0000-000000000001';
const reference = '12345678-1234-4123-8123-123456789abc';
const now = '2026-11-09T00:00:00.000Z';
const walletRow = {
  ledger_balance: '100.50', available_balance: '98.50',
  reserved_balance: '2.00', updated_at: now,
};

test('shared wallet data faults preserve the exact API contract at every consumer', async () => {
  const wallet = new WalletModel();
  const holdings = { findByUser: async () => [] };
  const portfolio = new PortfolioModel(holdings, wallet);
  const trade = new TradeModel(wallet);
  trade.findHoldings = async () => [];
  const pnl = new PnlModel(portfolio, holdings, null);
  pnl.findTrades = async () => [];
  const portfolioImport = new PortfolioImportModel(wallet, null);
  portfolioImport.inReview = async () => ({ holdings: [], cashBalance: 101.50 });
  portfolioImport.ineligibleBecause = async () => null;
  const leaderboard = new LeaderboardModel(portfolio);
  leaderboard.candidates = async () => [{ id: owner, name: 'Synthetic Account' }];
  let walletResult = { data: walletRow, error: null };
  let mfaAllowed = true;
  let cashFailure = null;
  const walletReads = [];
  const cashActions = [];
  const cleanupOwners = [];
  const original = config.supabase;
  function ownerFilter(field, id) {
    assert.equal(field, 'user_id');
    assert.equal(id, owner);
  }
  config.supabase = () => ({
    from(table) {
      if (table === 'holdings') {
        return { delete: () => ({ eq: async (field, id) => {
          ownerFilter(field, id);
          cleanupOwners.push(id);
          return { error: null };
        } }) };
      }
      const query = {
        select: () => query,
        order: () => query,
        eq: (field, id) => {
          if (table === 'wallets') {
            ownerFilter(field, id);
            walletReads.push(id);
          }
          if (table === 'trades' && field === 'side') return { data: [], error: null, count: 0 };
          return query;
        },
        limit: () => table === 'wallet_transactions' ? {
          data: [{ id: '1', type: 'deposit', amount: 1, balance_after: '101.50', reference_id: reference }],
          error: null,
        } : query,
        maybeSingle: async () => table === 'wallets' ? walletResult : {
          data: { ltp: '10.00', session_date: '2026-11-09' }, error: null,
        },
      };
      assert.ok(['wallets', 'daily_quotes', 'trades', 'wallet_transactions'].includes(table), table);
      return query;
    },
    rpc(name, args) {
      assert.equal(name, 'wallet_apply');
      cashActions.push(args);
      if (cashFailure) return { abortSignal: async () => ({ data: null, error: cashFailure }) };
      return { abortSignal: async () => ({
        data: {
          id: '1', userId: args.p_user_id, idempotencyKey: args.p_idempotency_key,
          type: args.p_type, amount: (args.p_type === 'withdrawal' ? '-' : '') + args.p_amount,
          balanceAfter: 101.50, referenceId: reference, createdAt: now,
        },
        error: null,
      }) };
    },
  });

  class Fixture {}
  Module({
    controllers: [
      WalletController, TradeController, PortfolioController, AccountSummaryController,
      PnlController, PortfolioImportController, LeaderboardController,
    ],
    providers: [
      [WalletModel, wallet], [TradeModel, trade], [HoldingModel, holdings], [PortfolioModel, portfolio],
      [AccountSummaryModel, new AccountSummaryModel(portfolio, wallet)], [PnlModel, pnl],
      [PortfolioImportModel, portfolioImport], [LeaderboardModel, leaderboard],
      [UserModel, {
        resolveIdentity: async token => token === 'fixture' ? { id: owner, role: 'user', aal: 'aal2' } : null,
        walletAccess: async () => ({ allowed: mfaAllowed }),
      }],
    ].map(([provide, useValue]) => ({ provide, useValue })),
  })(Fixture);

  let app;
  try {
    app = await NestFactory.create(Fixture, { logger: false });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
    await app.listen(0, '127.0.0.1');
    const base = 'http://127.0.0.1:' + app.getHttpServer().address().port + '/api';
    const request = (path, { method = 'GET', body, auth = true } = {}) => fetch(base + path, {
      method, body: body && JSON.stringify(body),
      headers: {
        ...(auth ? { Authorization: 'Bearer fixture' } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
    });
    async function expectResponse(path, expected, options) {
      const response = await request(path, options);
      assert.equal(response.status, expected.getStatus(), path);
      assert.deepEqual(await response.json(), expected.getResponse(), path);
    }

    const successful = await request('/wallet');
    assert.equal(successful.status, 200);
    assert.deepEqual(await successful.json(), {
      userId: owner, ledgerBalance: '100.50', availableBalance: '98.50',
      reservedBalance: '2.00', updatedAt: now,
    });
    const quote = await request('/trades/quote/GP');
    assert.equal(quote.status, 200);
    assert.equal((await quote.json()).availableBalance, '98.50');
    const beforeDenials = walletReads.length;
    assert.equal((await request('/wallet', { auth: false })).status, 401);
    mfaAllowed = false;
    assert.equal((await request('/trades/quote/GP')).status, 403);
    assert.equal(walletReads.length, beforeDenials);
    mfaAllowed = true;

    const importPath = '/portfolio/import/3/confirm';
    const decimalError = new ServiceUnavailableException('Exact decimal wallet value unavailable');
    for (const [data, error, expected] of [
      [null, null, new NotFoundException('Wallet not provisioned. Contact the simulator owner.')],
      [null, { message: 'Fixture provider detail' }, new ServiceUnavailableException('Wallet is temporarily unavailable')],
      [{ ...walletRow, available_balance: 98.50 }, null, decimalError],
    ]) {
      walletResult = { data, error };
      for (const path of ['/wallet', '/trades/quote/GP', '/portfolio', '/portfolio/pnl', '/portfolio/summary'])
        await expectResponse(path, expected);
      await expectResponse(importPath, expected, { method: 'POST' });
      await expectResponse('/leaderboard', new ServiceUnavailableException('Leaderboard is temporarily unavailable'));
    }
    assert.deepEqual(cashActions, []);
    assert.deepEqual(cleanupOwners, [owner, owner, owner]);

    walletResult = { data: walletRow, error: null };
    await expectResponse('/wallet/history', decimalError);
    for (const type of ['deposit', 'withdraw']) {
      await expectResponse('/wallet/' + type, decimalError, {
        method: 'POST', body: { amount: '1.00', idempotencyKey: 'fixture-' + type },
      });
    }
    await expectResponse(importPath, decimalError, { method: 'POST' });
    assert.deepEqual(cashActions.map(args => [args.p_user_id, args.p_type, args.p_idempotency_key]), [
      [owner, 'deposit', 'fixture-deposit'],
      [owner, 'withdrawal', 'fixture-withdraw'],
      [owner, 'deposit', 'portfolio-import-3-cash'],
    ]);

    // Only the converted data errors are translated by the import endpoint.
    cashFailure = { code: '22023', message: 'Fixture cash request conflict' };
    const otherImportFailure = await request(importPath, { method: 'POST' });
    assert.equal(otherImportFailure.status, 500);
    assert.deepEqual(await otherImportFailure.json(), {
      statusCode: 500, message: 'Internal server error',
    });
  } finally {
    if (app) await app.close();
    config.supabase = original;
  }
});
