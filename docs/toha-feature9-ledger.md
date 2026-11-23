# Feature 9: full-history ledger handoff

Status: implementation and local verification only. No shared Supabase deployment, financial mutation, commit or push is authorized or performed.

## Contract and architecture

Next.js Ledger View -> ledger coordinator/API -> guarded LedgerController -> dedicated LedgerModel -> public.ledger_read_page.

WalletModel.getCashHistory and TradeModel.findTrades retain their existing contracts and limits for their existing consumers. Wallet History and its graph are unchanged. AppModule changes only register LedgerModel.

GET /api/ledger accepts:
- period: 1D, 1W, 1M (default), 1Y, all, custom.
- kind: all (default), cash, shares.
- type: initial_capital, deposit, withdrawal, buy, sell, other.
- symbol: exact uppercase normalized company code.
- reference: cash:<bigint>, shares:<bigint>, or exact cash reference UUID.
- from/to: custom UTC calendar dates; at least one is required for custom, forbidden with predefined periods.
- limit: 1..100, default 25.
- cursor: signed opaque token. Offset is no longer supported.

Unsupported, repeated, empty, malformed and contradictory parameters return 400. No owner parameter is accepted.
AuthGuard and WalletMfaGuard protect list and details. Successful responses use Cache-Control: private, no-store.

Response:
- entries: source-specific records with string bigint IDs and persisted decimal strings.
- effective: period, anchor, from (nullable), until (exclusive), all timestamps in UTC with six fractional digits.
- pagination: limit, hasMore, nextCursor (nullable), pageCursor, totalCount:null.
- consistency: explicit anchored-browsing caveat.

GET /api/ledger/:recordId returns {entry,relatedEntry}. The reciprocal verified record is fetched without the list's date/page restrictions. Cross-owner or absent records return the same 404. Changed/broken verified associations fail closed with 503.

Each entry includes id, sourceId, sourceRank, date, kind, type, category, symbol, quantity, amount, fee, price, total, realizedPnl, balanceAfter, reference, note, settlement.
Settlement includes status (verified/missing/ambiguous/unavailable/inconsistent), tradeId, cashTransactionId, cashReferenceId, relatedRecordId and method.
No raw operation idempotency keys are exposed.

## Financial integrity

Persisted rule: same user and wallet_transactions.idempotency_key = 'trade:' || trades.idempotency_key.
Both sides must be unique; type must equal trade side.
Cash amount must equal -trade.total for BUY and +trade.total for SELL.
Recorded total must equal round(quantity * price,2) + fee (BUY) or - fee (SELL).
All checks are PostgreSQL numeric arithmetic using recorded fee, never today's fee rate.
Cash amounts are not reconstructed; trades have null cash amount.
Share signs are positive for BUY and negative for SELL.
Fees occur on trade records only. No extra fee cash posting or financial mutation exists.
Null is distinct from zero. Unknown historical cash types retain their actual type under Other.
Ordinary nontrading cash has unavailable trade association; this does not mean its cash posting is missing.
The owner reports historical BUY links shares:1 -> cash:14 and shares:2 -> cash:16 verified. Tests use independent synthetic fixtures, never these private live rows.

## Pagination and time semantics

Each database branch filters by owner and all active predicates before LIMIT N+1. The merge orders by (created_at DESC, source_rank DESC, id DESC), cash rank 1 and shares rank 0, then retains N+1 globally. Only N are enriched/emitted. No lifetime row ceiling exists and no full-history count is requested.
Symbol filters include shares and cash with verified settlement consistency; unlinked cash is not assigned a guessed company.

Cursor: HMAC-SHA256, version 1, owner, canonical filters including page size, effective UTC bounds/anchor, last emitted timestamp/rank/bigint ID and absolute 24-hour expiry.
pageCursor also represents the first page with null continuation, so Previous preserves its original anchor. Filters reset cursor history. Changing signing secret invalidates old tokens.
The cursor is signed, not encrypted; treat it as opaque, but do not put credentials in it.

1D subtracts 24 hours; 1W subtracts 7 days. 1M/1Y subtract calendar month/year in PostgreSQL with UTC timezone (month ends/leap days clamp). Ranges are [from,until).
All Time removes the lower date bound but retains the anchor and bounded pages.
Custom starts at selected UTC midnight and includes the entire selected To date by using next-day midnight, capped at the anchor. Future-only custom bounds may return an empty result.
The browser displays server-resolved exact bounds. Selecting or editing custom dates marks Custom; Apply commits the date filter.
Predefined period controls apply immediately. Other form controls apply using Apply filters.

Anchoring is not a persistent MVCC snapshot. Ordinary new transactions above the anchor do not shift pages; late commits/backdated inserts or edits/deletions can affect visibility. Refresh/Reset starts a fresh browse. No long-lived transaction is retained across HTTP requests.

## Configuration (after approval only)

Set LEDGER_CURSOR_SECRET in backend .env or the deployment's secret manager to a privately generated high-entropy value of at least 32 bytes.
Generate/manage it privately with an approved password/secret manager. Do not send it to chat, log it, prefix it NEXT_PUBLIC_, or commit .env.
No production secret was generated by this implementation. Synthetic fixed keys exist only in isolated test processes.
Without the setting list reads fail safely with 503; no unsigned fallback exists.

## Database delivery and deployment order

See backend/proposals/ledger/README.md and numbered SQL files.
The shared database still needs the approved RPC and chronological indexes before this app version can serve full history.
Do not run SQL automatically from application startup.
Do not modify execute_trade, wallet_apply, their grants, existing indexes, RLS policies or historical data.

## Reproducible local checks

Backend: npm run build; node --test tests/*.test.cjs.
Frontend: npm run build; npm run lint; npx tsc --noEmit --incremental false; node --test tests/*.test.cjs.
Whitespace: git diff --check.

Disposable SQL runner: set DSE_PGLITE_PATH to an isolated installation of @electric-sql/pglite, then run from backend:
node --test tests/database/ledger-database.test.cjs
No DSN, Supabase URL, .env, persisted DB directory or network service is accepted by that harness. Without DSE_PGLITE_PATH it explicitly skips, which is not a pass.
Docker was unavailable locally; PGlite runs PostgreSQL in memory. It does not establish hosted Supabase configuration, production load characteristics or concurrent multi-session settlement behavior.
Fixtures contain 955 owner cash rows and 305 owner trades, plus another owner's records. Exhaustive pages assert all 1,260 owner events appear once. Test IDs exceed Number.MAX_SAFE_INTEGER; fixtures include timestamp collisions, null/zero, missing/inconsistent/ambiguous links, BUY/SELL, custom ranges, RLS and grants.

Browser: start the frontend production server at 127.0.0.1:3107; set DSE_PGLITE_PATH and a private DSE_SCREENSHOT_DIR; run node tests/ledger-browser.cjs from frontend.
It uses the actual LedgerController/Model, read RPC and disposable fixtures; browser account/MFA responses are synthetic and all other API/external origins are blocked.
Desktop 1440 and mobile 390, both themes, periods/custom, deep browsing, reciprocal details, keyboard focus, stale replies, empty/error/retry and MFA re-locking are exercised.

## Manual acceptance after approved deployment

1. Sign in normally; enrolled MFA must protect both list and details.
2. Open /ledger: 1M selected; inspect effective UTC bounds and original recorded values.
3. Inspect shares:1 -> cash:14 and shares:2 -> cash:16; verify reciprocal IDs, cash type, signed amounts and original fee.
4. Select All Time; navigate Next/Previous beyond old limits on an approved test account without creating shared financial test records.
5. Exercise symbol, event, kind, reference and Custom filters; verify page reset and explicit Custom state.
6. Open related records outside the list's date/page filters.
7. Confirm another user cannot obtain records or reuse a cursor.
8. Review desktop/mobile, themes, keyboard and touch; confirm Wallet History/chart unchanged.
9. Trigger a safe network failure and retry; no old account/filter response may overwrite current state.
10. Review DB privilege/index verification and production query plans before acceptance.

## Separate issues and limits

Existing wallet-mfa-browser.cjs has a trading-route allowlist mismatch; account-mvc-browser.cjs has shared-header mobile overflow. Neither shared code nor tests are changed here. Their previous failures remain outstanding unless a fresh run is explicitly reported.
The frontend build reported an existing Next.js security vulnerability warning. No dependency upgrade is part of this scope.
No shared Supabase acceptance, live trade execution, multi-session settlement stress test or production index deployment was performed.

## Final validation record

Executed for this implementation:
- backend npm run build: passed.
- backend with DSE_PGLITE_PATH set: node --test tests/*.test.cjs tests/database/ledger-database.test.cjs: 111 passed, 0 failed, 0 skipped (100 ordinary backend tests plus 11 reported disposable-database tests, including the suite container).
- frontend node --test tests/*.test.cjs: 86 passed, 0 failed.
- frontend npm run build: passed on retry. The first attempt stopped after compilation with the existing Next.js security reminder; the retry passed while retaining that warning. No dependency upgrade was made.
- frontend npm run lint: passed.
- frontend npx tsc --noEmit --incremental false: passed.
- frontend ledger-browser.cjs: all four 1440/390 light/dark configurations passed against the actual disposable read RPC.
- git diff --check: passed.
- protected-file comparison against f76c3aa: wallet/trade Models, guards, wallet/profile/shared frontend components and both package manifests/locks unchanged.

Not executed: shared Supabase migrations, hosted privilege/RLS acceptance, production concurrent-index builds, real financial mutations, multi-session settlement stress tests, and the two broader browser suites previously known to fail. Docker was unavailable; in-memory PostgreSQL was used instead.
Synthetic screenshots are outside the repository in the chat's private visualization output directory.

## Changed-file responsibilities and proposed staging manifest

The categorized Sprint 2 allowlist is docs/toha-feature9-staging-manifest.txt. Lines beginning with # are category labels. The manifest is for review before staging.

| Files | Why |
| --- | --- |
| backend/src/app.module.ts | Only import/register LedgerModel. |
| backend/src/controllers/ledger.controller.ts | Guarded list/detail routes, validation and delegation. |
| backend/src/controllers/ledger-query.ts | Strict query/date/reference/record-ID validation. |
| backend/src/models/ledger.model.ts | Owner-bound RPC reads, exact-value validation, reciprocal details. |
| backend/src/models/ledger-cursor.ts | Signed owner/filter/bounds/expiry-bound continuation and current-page tokens. |
| backend/src/models/ledger.types.ts | Ledger-specific backend contracts. |
| backend/proposals/ledger/01_ledger_read_page.up.sql | Complete reviewed read-only RPC and function grants proposal. |
| backend/proposals/ledger/02_ledger_indexes.up.sql | Two additive chronological index proposals. |
| backend/proposals/ledger/03_ledger.verify.sql | Read-only deployment/security/index checks. |
| backend/proposals/ledger/04_ledger.rollback.sql | Removes only new ledger database objects. |
| backend/proposals/ledger/README.md | Exact preflight, SQL Editor order, security and rollback instructions. |
| backend/tests/ledger.test.cjs | Query, cursor, Model, auth/MFA and HTTP tests. |
| backend/tests/database/ledger-db-fixture.cjs | Isolated synthetic lifetime dataset and parameterized test RPC adapter. |
| backend/tests/database/ledger-database.test.cjs | Actual SQL, pagination, linkage, permissions, plans and rollback tests. |
| frontend/lib/ledger-api.ts | Period/cursor/detail contracts and session-safe authenticated transport. |
| frontend/app/ledger/use-ledger.ts | List/detail request coordination and stale-session protection. |
| frontend/app/ledger/ledger-view.tsx | Extends existing layout with periods, cursor navigation and verified related details. |
| frontend/app/ledger/ledger.css | Preserved ledger-only responsive header containment. |
| frontend/tests/ledger.test.cjs | API/coordinator/session/detail regression tests. |
| frontend/tests/ledger-browser.cjs | Synthetic real-SQL desktop/mobile/theme acceptance and screenshots. |
| docs/toha-feature9-ledger.md | API, deployment, financial-integrity, validation and manual-review handoff. |
| docs/toha-feature9-staging-manifest.txt | Exact staging allowlist. |

The Sprint 2 manifest covers the ledger, wallet chart, responsive header, Next.js patch and regression tests on branch toha. The pre-existing untracked .vscode directory is excluded.
Do not stage the workspace wholesale. Exclude .env, database exports, runtime dependencies, dist/.next, screenshots and unrelated files.
No new branch, commit, push, merge, PR or shared database deployment was performed.
