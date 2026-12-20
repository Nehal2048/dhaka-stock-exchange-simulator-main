# Sprint 4 final integration, regression and MVC audit

## Final F2 shared-read MVC correction

This update supersedes the F2 limitation and staging readiness verdict in the prior approved correction below. The shared read paths now emit typed domain errors. Existing wallet amounts, query predicates, exact string conversions, membership checks, and transaction/RPC behavior are unchanged. This pass added no application-wide filter and changed no shared feature logic.

### Caller inventory and transport behavior

| Model call path | Affected endpoint and response ownership |
| --- | --- |
| `WalletController.getWallet → WalletModel.getWallet` | `GET /api/wallet`. Existing scoped wallet controller filter. |
| `TradeController.getQuote → TradeModel.getQuote → WalletModel.getWallet` | `GET /api/trades/quote/:symbol`. Wallet-data filter on the quote method alone. `buy` and `sell` still use `execute_trade` and never invoke the disabled wallet hooks. |
| `PortfolioController.getPortfolio → PortfolioModel.getPortfolio → WalletModel.getWallet` | `GET /api/portfolio`. Filter on the totals method. Holdings routes do not perform the wallet read. |
| `PnlController.getReport → PnlModel.getReport → PortfolioModel.getPortfolio → WalletModel.getWallet` | `GET /api/portfolio/pnl`. Filter on the report method. |
| `AccountSummaryController.getSummary → AccountSummaryModel.getSummary → WalletModel.getWallet` | `GET /api/portfolio/summary`, via both its direct wallet read and its Portfolio read. Filter on the summary method. Existing F11 authorization and caching are deferred and unchanged. |
| `PortfolioImportController.confirm → PortfolioImportModel.confirm → setCash → WalletModel.getWallet/deposit/withdraw` | `POST /api/portfolio/import/:id/confirm`. Filter restricted to wallet-data errors to preserve existing responses for other import failures. No changes to confirmation, retry, cleanup, or atomicity rules. |
| `LeaderboardController.get → LeaderboardModel.getLeaderboard → PortfolioModel.getPortfolio → WalletModel.getWallet` | `GET /api/leaderboard`. Its existing Model-wide unavailability handling and controller translation continue to emit the leaderboard's own 503 body. |
| `WalletModel.decimal` helper | Called by wallet read, cash history, and cash mutation result validation, including import cash adjustment. Invalid values still return the exact old 503 response. |
| `WalletModel.getAvailableBalance/debit/credit` | No production caller found. Existing hook tests verify rejection, and software settlement remains disabled. These methods now throw `DomainError('unavailable', ...)` with the original messages. |

The five shared endpoints only received method-level transport metadata. `backend/src/wallet-data-http.filter.ts` reuses the existing HTTP translation and catches only `WalletDataError`. `backend/tests/wallet-shared-boundary.test.cjs` compares exact HTTP status and JSON to the previous Nest exceptions for missing, unavailable and malformed wallet data; it also checks wallet history and cash result validation, F16's generic error, F15's unchanged unrelated error response, and authentication and MFA rejection before wallet reads. All inputs and provider writes used loopback fixtures.

**Revised MVC verdicts:** F2 **PASS** for the audited strict Model/HTTP boundary. All assigned feature flows **PASS** for that boundary. The integrated project remains **PASS WITH LIMITATIONS**, because the audit did not refactor teammate-owned models and the agreed shared feature and security deferrals remain visible. This is a narrower architecture verdict than a full production-release sign-off.

### Final staging manifest supplement

The exact matrix in “Exact final staging manifest” remains the baseline. Add the seven paths below. The matrix's shared hunk review, owner-private recovery and archive exclusions and tooling holds still apply. Keep all credentials, exports, backups, environment files and generated artifacts out.

| Additional path | Proposed action |
| --- | --- |
| `backend/src/controllers/account-summary.controller.ts` | Candidate, F2 error filter metadata only |
| `backend/src/controllers/pnl.controller.ts` | Candidate, F2 error filter metadata only |
| `backend/src/controllers/portfolio-import.controller.ts` | Candidate, F2 error filter metadata only |
| `backend/src/controllers/portfolio.controller.ts` | Candidate, F2 error filter metadata only |
| `backend/src/controllers/trade.controller.ts` | Candidate, F2 error filter metadata only |
| `backend/src/wallet-data-http.filter.ts` | Candidate, wallet-data exception adapter |
| `backend/tests/wallet-shared-boundary.test.cjs` | Candidate, exact shared HTTP response regression |

`backend/src/models/wallet.model.ts` and `backend/tests/wallet-cash.test.cjs` are already listed in the baseline matrix and include the final F2 changes. The report remains a staging candidate. No files were staged, and no branch or hosted database state was changed by the correction.

**Final validation.** Both production builds and standalone TypeScript checks passed. The backend suite passed 118 tests with zero failures or skips. All ten selected browser scripts passed: account, account MVC, wallet MFA, wallet chart, guest routes, logout, ledger, leaderboard, chart UX and shared header. The isolated acceptance tests exercised API responses without hosted credentials. No SQL changed, and database deployment and unrelated audits were not repeated. `git diff --check` passed. The app is running at [localhost:3000](http://localhost:3000/), which returned 200. The backend returned the expected 401 to an unauthenticated identity request.

**Final submission verdict: PASS WITH LIMITATIONS, ready for staging approval.** The F2 technical blocker is resolved. The earlier accepted deferrals and the manifest's private file exclusions and owner review of shared hunks still apply. The branch remains `toha` at `a3fd897`, 30 ahead and 0 behind its upstream. The index remains empty.

## Approved final MVC and navigation corrections

This section updates the prior audit and clarification below. The existing deferrals still apply. Neither migrations nor dependency updates were made during this pass.

### Revised strict MVC verdicts

| Scope | Verdict | Evidence |
| --- | --- | --- |
| F1 Authentication and Profile | **PASS** | The authentication, identity, MFA, avatar and profile operations and profile validation now emit framework-independent domain errors. The auth/profile controller filters and the existing authentication guard translate them at the HTTP boundary. |
| F2 Wallet | **PASS WITH LIMITATIONS** | Wallet access, cash request validation, cash mutation and history-specific error handling now use domain errors. The shared wallet read contract and its exact-decimal helper, plus the disabled trade integration hooks, retain legacy HTTP exceptions. |
| F9 Ledger | **PASS** | Ledger read, response validation and cursor validation signal domain errors. The ledger controller filter owns the status and response body. Cursor behavior and RPC contracts are unchanged. |
| F16 Leaderboard | **PASS** for the audited MVC boundary | The Model still owns ranking and delegates authoritative valuation to Portfolio. The controller filter translates unavailable results. Known shared data and scaling limitations remain. |
| F17 Admin Dashboard | **PASS** | Models interpret administrative RPC outcomes and return domain failures. The admin controller filter maps those failures and preserves the role/AAL2 gate. |
| Trading competitions | **PASS** | The Model interprets the existing RPC responses, the two controllers map HTTP errors, and SQL remains responsible for lifecycle and scoring. |
| Assigned features overall | **PASS WITH LIMITATIONS** | F2's shared read boundary still needs a shared transport decision. |
| Integrated project | **PASS WITH LIMITATIONS** | The scoped paths preserve MVC authority. The F2 shared read and previously audited shared limitations remain. This focused pass did not restructure or recertify every teammate implementation. |

`backend/src/domain-error.ts` has no Nest or HTTP imports. `backend/src/domain-http.filter.ts` maps the six domain codes to the prior Nest exceptions. The filter is attached only to the assigned controllers. `backend/src/auth.guard.ts` and `backend/src/wallet-mfa.guard.ts` translate the matching error type at the existing guard boundary. An isolated HTTP test compares exact status and JSON against the previous Nest constructors, including default and custom unauthorized messages. Other error types follow existing Nest handling. Financial calculations, authentication conditions, authorization decisions and RPC arguments are unchanged.

**Shared change pending approval.** Automatic approval review rejected the initial application-wide filter proposal because its scope could affect shared consumers. The approved controller-scoped approach was implemented instead. `backend/src/models/wallet.model.ts:29,71–75,119,218` still has legacy errors. Changing the shared read conversion would require preserving responses on `AccountSummaryModel.getSummary` (:60), `PortfolioModel.getPortfolio` (:37), the trade model (:86) and portfolio import (:333). The proposed next step, if strict F2 purity is required, is a typed boundary mapping for those existing shared consumers, with exact HTTP tests, and a separate review of the disabled trade hooks. No teammate controller was changed to make this pass.

Both production builds and both TypeScript checks passed. The backend reported 117 application tests passed and the frontend 92 passed, with zero failures or skips. The isolated ledger database suite reported 11 passed under UTC. Docker-backed wallet, F17 and competition suites were not rerun because the engine was unavailable and no database code changed. The four advisory registry audits returned zero vulnerabilities, full and production-only, for both applications. Scoped browser-test lint passed.

The legacy sidebar script kept its filename so existing commands still work. Its assertions now check all 11 shared navigation destinations, single active entries including nested routes, desktop alignment and narrow wrapping, keyboard activation and a visible focus indicator, AA text contrast, reduced motion, and authenticated account-menu activation, contents and Escape dismissal. It tests both themes at four viewport widths. No application navigation redesign was required.

All 15 isolated browser scripts passed: account, account MVC, admin, avatar renewal, chart UX, competition, guest routes, Heritage landing, leaderboard, ledger, logout, profile menu, sidebar (now shared header), wallet MFA and wallet premium chart. No regression was detected in the executed suites. Docker acceptance and new hosted mutation scenarios are outside this conclusion.

**Git submission under the strict requirement remains NO-GO pending the F2 shared-read decision and explicit staging approval.** The failed-sidebar gate is resolved. The exact remaining technical decision is whether to approve a shared wallet HTTP boundary mapping or accept the documented legacy error contract. The final staging review should also confirm the labeled shared hunks and bundled recovery-tool exclusions. The previous unrelated deferrals remain accepted. Branch `toha` is unchanged and the index is empty.

### Exact final staging manifest

This supersedes the earlier staging proposals. It lists every current changed path. A candidate is proposed only. The index was left untouched. Review the five mixed-ownership paths by hunk, including any unrelated comment-only changes. The recovery exclusions are conservative: keep owner capture templates and rollback/disable copies local as well as all captured results. The acceptance and SQL Editor generator scripts that require excluded recovery source files are held as a group so the staged package does not advertise fresh-clone tooling that is missing its inputs. Application build and unit test inputs remain candidates.

Exclude all environment files, credentials, private configuration exports, complete and partial backups, archived copies, private recovery materials, editor configuration unrelated to the application, and generated files such as `backend/dist/`, `frontend/.next/`, `node_modules/`, temporary logs and screenshots. The exact visible exceptions are labeled below.

| Path | Proposed action |
| --- | --- |
| `backend/package-lock.json` | Candidate |
| `backend/package.json` | Candidate |
| `backend/src/app.module.ts` | Candidate |
| `backend/src/auth.guard.ts` | Candidate |
| `backend/src/controllers/admin.controller.ts` | Candidate |
| `backend/src/controllers/auth.controller.ts` | Candidate |
| `backend/src/controllers/leaderboard.controller.ts` | Candidate |
| `backend/src/controllers/ledger.controller.ts` | Candidate |
| `backend/src/controllers/profile.controller.ts` | Candidate |
| `backend/src/controllers/wallet.controller.ts` | Candidate |
| `backend/src/models/admin.model.ts` | Candidate |
| `backend/src/models/comment.model.ts` | Shared Sprint 4 hunks only, after ownership review |
| `backend/src/models/holding.model.ts` | Shared Sprint 4 hunks only, after ownership review |
| `backend/src/models/leaderboard.model.ts` | Candidate |
| `backend/src/models/ledger-cursor.ts` | Candidate |
| `backend/src/models/ledger.model.ts` | Candidate |
| `backend/src/models/market-sync.model.ts` | Shared Sprint 4 hunks only, after ownership review |
| `backend/src/models/portfolio.model.ts` | Shared Sprint 4 hunks only, after ownership review |
| `backend/src/models/trade.model.ts` | Shared Sprint 4 hunks only, after ownership review |
| `backend/src/models/user.model.ts` | Candidate |
| `backend/src/models/user/auth.operations.ts` | Candidate |
| `backend/src/models/user/avatar.operations.ts` | Candidate |
| `backend/src/models/user/identity.operations.ts` | Candidate |
| `backend/src/models/user/mfa.operations.ts` | Candidate |
| `backend/src/models/user/profile-validation.ts` | Candidate |
| `backend/src/models/user/profile.operations.ts` | Candidate |
| `backend/src/models/user/wallet-access.operations.ts` | Candidate |
| `backend/src/models/wallet.model.ts` | Candidate |
| `backend/src/wallet-mfa.guard.ts` | Candidate |
| `backend/tests/avatar-lifecycle.test.cjs` | Candidate |
| `backend/tests/ledger.test.cjs` | Candidate |
| `backend/tests/mfa-removal.test.cjs` | Candidate |
| `backend/tests/mvc-boundaries.test.cjs` | Candidate |
| `backend/tests/profile-wallet.test.cjs` | Candidate |
| `backend/tests/wallet-cash.test.cjs` | Candidate |
| `backend/tests/wallet-mfa.test.cjs` | Candidate |
| `frontend/app/admin/page.tsx` | Candidate |
| `frontend/app/components/auth-card.tsx` | Candidate |
| `frontend/app/components/profile-menu.tsx` | Candidate |
| `frontend/app/components/site-header.tsx` | Candidate |
| `frontend/app/components/theme-toggle.module.css` | Stage deliberate deletion |
| `frontend/app/components/theme-toggle.tsx` | Candidate |
| `frontend/app/dashboard.tsx` | Candidate |
| `frontend/app/leaderboard/page.tsx` | Candidate |
| `frontend/app/login/page.tsx` | Candidate |
| `frontend/app/login/use-login.ts` | Candidate |
| `frontend/app/page.tsx` | Candidate |
| `frontend/app/profile/profile.css` | Candidate |
| `frontend/app/reset-password/reset-password-form.tsx` | Candidate |
| `frontend/app/signup/page.tsx` | Candidate |
| `frontend/app/signup/signup-form.tsx` | Candidate |
| `frontend/app/wallet/wallet-view.tsx` | Candidate |
| `frontend/lib/admin-api.ts` | Candidate |
| `frontend/lib/api.ts` | Candidate |
| `frontend/lib/leaderboard-api.ts` | Candidate |
| `frontend/lib/profile-api.ts` | Candidate |
| `frontend/lib/session-lifecycle.ts` | Candidate |
| `frontend/lib/theme.ts` | Candidate |
| `frontend/package-lock.json` | Candidate |
| `frontend/tests/account-browser.cjs` | Candidate |
| `frontend/tests/account-mvc-browser.cjs` | Candidate |
| `frontend/tests/ledger-browser.cjs` | Candidate |
| `frontend/tests/logout-browser.cjs` | Candidate |
| `frontend/tests/sidebar-browser.cjs` | Candidate |
| `frontend/tests/wallet-mfa-browser.cjs` | Candidate |
| `frontend/tests/wallet-premium-chart-browser.cjs` | Candidate |
| `backend/proposals/sprint4-competitions/01_up.sql` | Candidate |
| `backend/proposals/sprint4-competitions/02_verify.sql` | Candidate |
| `backend/proposals/sprint4-competitions/03_rollback.sql` | Exclude |
| `backend/proposals/sprint4-competitions/README.md` | Candidate |
| `backend/proposals/sprint4-competitions/acceptance.py` | Hold with recovery-dependent tools |
| `backend/proposals/sprint4-f16/01_candidates.sql` | Candidate |
| `backend/proposals/sprint4-f16/acceptance.py` | Hold with recovery-dependent tools |
| `backend/proposals/sprint4-f17/01_preflight.sql` | Candidate |
| `backend/proposals/sprint4-f17/02_capture.sql` | Exclude |
| `backend/proposals/sprint4-f17/03_f17.up.sql` | Candidate |
| `backend/proposals/sprint4-f17/04_verify.sql` | Candidate |
| `backend/proposals/sprint4-f17/05_wallet.rollback.sql` | Exclude |
| `backend/proposals/sprint4-f17/06_verify_rollback.sql` | Exclude |
| `backend/proposals/sprint4-f17/07_admin_backend.up.sql` | Candidate |
| `backend/proposals/sprint4-f17/08_admin_dashboard.up.sql` | Candidate |
| `backend/proposals/sprint4-f17/BACKEND.md` | Candidate |
| `backend/proposals/sprint4-f17/README.md` | Candidate |
| `backend/proposals/sprint4-f17/acceptance.py` | Hold with recovery-dependent tools |
| `backend/proposals/sprint4-f17/access_contract.sql` | Candidate |
| `backend/proposals/sprint4-f17/fixture_functions.sql` | Candidate |
| `backend/proposals/sprint4-f17/fixture_schema.sql` | Candidate |
| `backend/proposals/sprint4-f17/hosted_function_contract.sql` | Candidate |
| `backend/proposals/sprint4-f17/sprint4-f17.rar` | Exclude |
| `backend/proposals/sprint4-f17/wallet_apply.keyed.sql` | Candidate |
| `backend/proposals/sprint4-preflight/MANUAL-BACKUP.md` | Exclude |
| `backend/proposals/sprint4-preflight/README.md` | Candidate |
| `backend/proposals/sprint4-preflight/STEP13C.md` | Candidate |
| `backend/proposals/sprint4-preflight/backup-shared-project.ps1` | Exclude |
| `backend/proposals/sprint4-preflight/managed-recovery-capture.sql` | Exclude |
| `backend/proposals/sprint4-preflight/owner-capture-split/01_routine_definitions.sql` | Exclude |
| `backend/proposals/sprint4-preflight/owner-capture-split/02_relation_acls.sql` | Exclude |
| `backend/proposals/sprint4-preflight/owner-capture-split/03_column_acls.sql` | Exclude |
| `backend/proposals/sprint4-preflight/owner-capture-split/04_protected_table_policies.sql` | Exclude |
| `backend/proposals/sprint4-preflight/owner-capture-split/05_trigger_definitions.sql` | Exclude |
| `backend/proposals/sprint4-preflight/owner-capture-split/06_role_memberships.sql` | Exclude |
| `backend/proposals/sprint4-preflight/owner-capture-split/07_api_role_paths.sql` | Exclude |
| `backend/proposals/sprint4-preflight/owner-capture-split/08_effective_table_grants.sql` | Exclude |
| `backend/proposals/sprint4-preflight/owner-capture-split/09_effective_column_grants.sql` | Exclude |
| `backend/proposals/sprint4-preflight/owner-capture-split/10_effective_sequence_grants.sql` | Exclude |
| `backend/proposals/sprint4-preflight/owner-capture-split/11_default_acls.sql` | Exclude |
| `backend/proposals/sprint4-preflight/owner-capture-split/12_sequence_acls.sql` | Exclude |
| `backend/proposals/sprint4-preflight/prepare_sql_editor.py` | Hold with recovery-dependent tools |
| `backend/proposals/sprint4-preflight/read-only/01_environment.sql` | Candidate |
| `backend/proposals/sprint4-preflight/read-only/02_relations_columns.sql` | Candidate |
| `backend/proposals/sprint4-preflight/read-only/03_constraints_indexes_views.sql` | Candidate |
| `backend/proposals/sprint4-preflight/read-only/04_triggers_policies.sql` | Candidate |
| `backend/proposals/sprint4-preflight/read-only/05_functions_fingerprints.sql` | Candidate |
| `backend/proposals/sprint4-preflight/read-only/06_roles_defaults.sql` | Candidate |
| `backend/proposals/sprint4-preflight/read-only/07_effective_grants.sql` | Candidate |
| `backend/proposals/sprint4-preflight/read-only/08_settings_and_storage.sql` | Candidate |
| `backend/proposals/sprint4-preflight/read-only/09_finance_aggregates.sql` | Candidate |
| `backend/proposals/sprint4-preflight/read-only/10_migration_history.sql` | Candidate |
| `backend/proposals/sprint4-preflight/read-only/11_f17_assertions.sql` | Candidate |
| `backend/proposals/sprint4-preflight/read-only/12_owner_and_wallet_gates.sql` | Candidate |
| `backend/proposals/sprint4-preflight/read-only/13_storage_policy_path.sql` | Candidate |
| `backend/proposals/sprint4-preflight/sql-editor/00_owner_private_capture.sql` | Exclude |
| `backend/proposals/sprint4-preflight/sql-editor/00a_financial_input_grants.sql` | Candidate |
| `backend/proposals/sprint4-preflight/sql-editor/00b_verify_financial_input_grants.sql` | Candidate |
| `backend/proposals/sprint4-preflight/sql-editor/01_f17_base.sql` | Candidate |
| `backend/proposals/sprint4-preflight/sql-editor/02_verify_f17_base.sql` | Candidate |
| `backend/proposals/sprint4-preflight/sql-editor/03_f17_admin_backend.sql` | Candidate |
| `backend/proposals/sprint4-preflight/sql-editor/03a_verify_avatar_policy.sql` | Candidate |
| `backend/proposals/sprint4-preflight/sql-editor/04_f17_admin_dashboard.sql` | Candidate |
| `backend/proposals/sprint4-preflight/sql-editor/04a_verify_f17_admin.sql` | Candidate |
| `backend/proposals/sprint4-preflight/sql-editor/05_competitions.sql` | Candidate |
| `backend/proposals/sprint4-preflight/sql-editor/06_verify_competitions.sql` | Candidate |
| `backend/proposals/sprint4-preflight/sql-editor/07_f16_candidates.sql` | Candidate |
| `backend/proposals/sprint4-preflight/sql-editor/08_verify_f16.sql` | Candidate |
| `backend/proposals/sprint4-preflight/sql-editor/88_restore_financial_input_grants.sql` | Exclude |
| `backend/proposals/sprint4-preflight/sql-editor/89_disable_f16.sql` | Exclude |
| `backend/proposals/sprint4-preflight/sql-editor/90_disable_competitions.sql` | Exclude |
| `backend/proposals/sprint4-preflight/sql-editor/91_f17_wallet_rollback.sql` | Exclude |
| `backend/proposals/sprint4-preflight/sql-editor/92_verify_f17_wallet_rollback.sql` | Exclude |
| `backend/src/controllers/competition.controller.ts` | Candidate |
| `backend/src/domain-error.ts` | Candidate |
| `backend/src/domain-http.filter.ts` | Candidate |
| `backend/src/models/competition.model.ts` | Candidate |
| `backend/tests/competition.test.cjs` | Candidate |
| `backend/tests/f17-admin.test.cjs` | Candidate |
| `backend/tests/leaderboard.test.cjs` | Candidate |
| `docs/sprint4-f16-backend.md` | Candidate |
| `docs/sprint4-f16-f17-plan.md` | Candidate |
| `docs/sprint4-final-integration-report.md` | Candidate |
| `docs/sprint4-known-issues.md` | Candidate |
| `docs/sprint4-manual-demonstration.md` | Candidate |
| `docs/sprint4-verify.sql` | Candidate |
| `frontend/app/admin/admin-management.tsx` | Candidate |
| `frontend/app/admin/admin-ui.tsx` | Candidate |
| `frontend/app/admin/admin-view.tsx` | Candidate |
| `frontend/app/api/guest-session/route.ts` | Candidate |
| `frontend/app/competitions/competition-view.tsx` | Candidate |
| `frontend/app/competitions/page.tsx` | Candidate |
| `frontend/app/components/guest-route.tsx` | Candidate |
| `frontend/app/components/theme-toggle.css` | Candidate |
| `frontend/app/dashboard/page.tsx` | Candidate |
| `frontend/app/heritage-landing.css` | Candidate |
| `frontend/app/heritage-landing.tsx` | Candidate |
| `frontend/app/leaderboard/leaderboard-view.tsx` | Candidate |
| `frontend/app/leaderboard/use-leaderboard.ts` | Candidate |
| `frontend/debug.log` | Exclude |
| `frontend/lib/competition-api.ts` | Candidate |
| `frontend/lib/guest-session-server.ts` | Candidate |
| `frontend/proxy.ts` | Candidate |
| `frontend/public/heritage-dhaka.webp` | Candidate |
| `frontend/tests/admin-browser.cjs` | Candidate |
| `frontend/tests/competition-browser.cjs` | Candidate |
| `frontend/tests/guest-routes-browser.cjs` | Candidate |
| `frontend/tests/heritage-landing-browser.cjs` | Candidate |
| `frontend/tests/leaderboard-browser.cjs` | Candidate |
| `frontend/tests/leaderboard.test.cjs` | Candidate |
| `frontend/tests/profile-menu-browser.cjs` | Candidate |

## Focused submission clarification

The comprehensive audit below is the baseline. The focused pass uses its own results and did not repeat hosted verification, the dependency audit, Docker tests, or the full build and regression matrix. It adds explicit private/no-store response headers to successful F1 signup, login, refresh, current identity and private profile reads. Authorization and token handling remain in the same guards and models. The owner-approved shared deferrals remain in effect.

### Strict MVC limitations by feature

Only Model-to-HTTP coupling in this table is a strict layer violation. The other entries are shared authorization, cache, data or operational findings with their associated boundary.

| Feature | File and line | Current implementation | Expected responsibility | Severity | Origin | Smallest correction | Submission blocker |
| --- | --- | --- | --- | --- | --- | --- | --- |
| F1 auth and MFA | `backend/src/models/user/auth.operations.ts:28`, `backend/src/models/user/mfa.operations.ts:32` | Domain operations throw Nest HTTP exceptions. | Models signal domain failures; the HTTP layer maps status and response. | Minor MVC | Inherited from the integrated F1 implementation, which is part of the user's earlier contributions. | Map typed auth errors in a feature-scoped filter, preserving the existing API contract. | Owner decision if pure MVC is mandatory. |
| F1 auth and profile | `backend/src/controllers/auth.controller.ts:55`, `backend/src/controllers/profile.controller.ts:78` | Previously omitted explicit cache protection on successful private responses. | Response cache policy belongs in the controller. | Minor security hygiene | Inherited endpoint defaults, with Sprint 4 introducing new navigation use of identity. | Applied `private, no-store` using existing Nest headers. | Resolved for the audited success responses. |
| F2 wallet | `backend/src/models/wallet.model.ts:149–180` | Wallet logic selects Nest HTTP error types when validating input and interpreting RPC failures. | Model retains money rules and signals failures; controller/filter chooses HTTP representation. | Minor MVC | Inherited from the integrated F2 implementation. | Map typed wallet errors at the HTTP boundary with existing contract tests. | Owner decision if pure MVC is mandatory. |
| F9 ledger | `backend/src/models/ledger.model.ts:36–41,160–187` | Model emits HTTP exceptions for unavailable and missing ledger results. | Domain errors belong in the Model; HTTP status mapping belongs at the API. | Minor MVC | Inherited from the user's integrated F9 implementation. | Map unavailable and missing ledger failures in an endpoint-scoped filter. | Owner decision if pure MVC is mandatory. |
| F16 leaderboard | `backend/src/models/leaderboard.model.ts:81` | Model throws Nest service-unavailable directly. | Model owns safe availability decisions; API owns HTTP mapping. | Minor MVC | Sprint 4 assigned implementation using existing project conventions. | Translate a single typed leaderboard availability error in the HTTP layer after approval. | Owner decision if pure MVC is mandatory. |
| F17 admin | `backend/src/models/admin.model.ts:163–174` | Model maps database outcomes directly to Nest HTTP exceptions. | Model should classify administrative failure; controller/filter should select the status. | Minor MVC | Sprint 4 assigned implementation using existing conventions. | Translate one feature's typed failures in a scoped exception filter after approval. | Owner decision if pure MVC is mandatory. |
| Competitions | `backend/src/models/competition.model.ts:46–55` | Model translates SQL failures to Nest HTTP exceptions. | Model should classify competition errors; HTTP layer should emit status and message. | Minor MVC | Sprint 4 assigned implementation. | Map typed competition failures at both REST controllers or a shared feature filter. | Owner decision if pure MVC is mandatory. |
| F11 account summary | `backend/src/controllers/account-summary.controller.ts:11–19` | The route omits wallet step-up and explicit private cache policy. | Guard and controller enforce protection and cache settings. | Major security, separate from MVC separation | Teammate-owned, inherited. | F11 owner adds the existing guard/header and regression coverage. | Approved deferral. |
| Shared F8 and F15 inputs | `backend/src/models/portfolio.model.ts:68–78`, `backend/proposals/sprint4-f16/01_candidates.sql:12–18` | A bounded sell read can truncate P/L, and historical holdings-only imports can lack durable evidence. | Model and persistence own complete aggregation and atomic import state. | Major financial integrity, separate from MVC separation | Inherited shared behavior. Sprint 4 added completeness and eligibility safeguards. | Shared owners correct the aggregate and import transaction/reconciliation separately. | Approved deferrals. |
| F16 valuation scale | `backend/src/models/leaderboard.model.ts:42–76` | Per-request candidate walk and independent portfolio reads. | Model owns aggregation and, if needed, the consistency/load envelope. | Operational limitation | Sprint 4 assigned implementation. | Measure representative load before changing the read architecture. | No for class submission under the agreed scope. |

**Strict verdicts:** F1 **PASS WITH LIMITATIONS** (HTTP exception coupling and a correctly scoped navigation adapter). F2 **PASS WITH LIMITATIONS** (wallet Model HTTP coupling). F9 **PASS WITH LIMITATIONS** (ledger Model HTTP coupling). F16 **PASS WITH LIMITATIONS** (HTTP coupling and shared valuation limits). F17 **PASS WITH LIMITATIONS** (administrative Model HTTP coupling). Trading competitions **PASS WITH LIMITATIONS** (HTTP coupling in the SQL outcome adapter). Model authority and guard behavior remain intact. No large Model/error-contract refactor was undertaken.

### Submission decisions and exact staging candidates

| Classification | Decision or remaining action |
| --- | --- |
| Must fix before submission | Resolve failing assigned browser coverage, or explicitly agree on the disposition of a superseded acceptance contract. Keep all meaningful checks intact until that decision. |
| Requires owner decision | Confirm whether framework-typed Model errors are acceptable for grading, or approve a feature-scoped error mapping change. Approve replacing the legacy sidebar acceptance target with equivalent checks for the current main navigation, or request restoration of the retired design. |
| Previously agreed deferral | Keep historical imports, lifetime P/L, F11, unrelated lint, stale quotes and the deferred full backup documented. None requires newly reopening work before submission. |
| File exclusion or staging concern | Exclude the RAR archive and browser debug log. Review exact staged paths and inspect shared hunks. Keep private output, credentials and generated data out of the index. |
| Team-owned issue | Preserve shared implementation and coordinate with the F11, F15 and market-data owners. Review ownership of the touched shared holding, portfolio, trade, comments and market-sync hunks before adding them. |

**Exact staging proposal.** The paths in the initial working-tree inventory remain the candidate manifest, except `backend/proposals/sprint4-f17/sprint4-f17.rar` and the explicitly owner-private materials listed below. The follow-up adds `backend/src/controllers/profile.controller.ts`, `frontend/tests/ledger-browser.cjs`, `frontend/tests/wallet-premium-chart-browser.cjs`, and `docs/sprint4-final-integration-report.md` to that manifest. `frontend/tests/sidebar-browser.cjs` remains on hold pending the layout-contract decision. The already-listed `backend/src/controllers/auth.controller.ts`, `backend/tests/mvc-boundaries.test.cjs`, `frontend/tests/account-browser.cjs`, `frontend/tests/account-mvc-browser.cjs`, `frontend/tests/guest-routes-browser.cjs`, `frontend/tests/logout-browser.cjs`, and `frontend/tests/wallet-mfa-browser.cjs` incorporate the focused corrections. Preserve shared-hunk review as a staging prerequisite.

Exclude `frontend/debug.log`, `backend/.env`, `frontend/.env.local`, `backend/dist/`, `frontend/.next/`, dependency installs, temporary screenshots, the RAR archive, private captures and exports, all full or partial data dumps, and machine-local credentials/configuration. Owner-only capture and workstation backup helpers to retain locally unless their inclusion is explicitly approved: `backend/proposals/sprint4-preflight/backup-shared-project.ps1`, `backend/proposals/sprint4-preflight/managed-recovery-capture.sql`, `backend/proposals/sprint4-preflight/owner-capture-split/`, and `backend/proposals/sprint4-preflight/sql-editor/00_owner_private_capture.sql`. The reviewed forward deployment SQL remains in the staging proposal. The final manifest excludes rollback SQL and retains it in the private operator package.

### Focused browser rerun

| Previously failing script | Root cause and focused correction | Final result |
| --- | --- | --- |
| `frontend/tests/account-browser.cjs` | Outdated fixed sidebar and heading selectors, and the theme control had moved into the account menu. Verify the active responsive navigation link, semantic page heading, focus and reduced motion, and use the actual menu control. | PASS |
| `frontend/tests/account-mvc-browser.cjs` | Outdated expiry destination and missing identity mock. Let the real same-origin session endpoint run, model an expired identity response alongside refresh failure, and require visible login at `/login`. | PASS |
| `frontend/tests/ledger-browser.cjs` | Missing identity and unread-alert responses. Keep SQL-backed ledger and permission fixture coverage, including filters, keyset pages, detail, retry, stale responses and MFA. | PASS |
| `frontend/tests/logout-browser.cjs` | Missing identity/alerts mocks, same-origin session endpoint intercepted, obsolete menu interaction, and fixture credentials restored on every document load. Seed once and exercise the actual menu, landing and all four revocation states. | PASS |
| `frontend/tests/sidebar-browser.cjs` | Obsolete wallet heading and incompatible legacy fixed-sidebar contract. Updated the heading only. The existing assertions for desktop sidebar visibility, palette, contrast, focus, reduced motion and screenshots remain. The desktop visibility assertion still fails because the approved UI has a shared header rather than the retired sidebar. Automatic approval review rejected replacing that assertion block because doing so could remove meaningful legacy coverage. Authorize migration of the coverage or decide whether legacy layout acceptance is still required. | FAIL |
| `frontend/tests/wallet-mfa-browser.cjs` | Missing unread-alert fixture, same-origin session endpoint intercepted, obsolete menu interaction. Keep the actual local Nest fixture for wallet MFA and use real guest navigation. | PASS |
| `frontend/tests/wallet-premium-chart-browser.cjs` | Obsolete chart-local theme control. Verify the shared Day/Night switch with keyboard and system fallback, then keep chart geometry and interactions. Verify the two removed sections are absent. | PASS |

Six of seven previously failed scripts passed. The additional guest-route, Heritage landing and profile-menu spot checks all passed. The nine passes and one fail are focused executions; the five other passing baseline scripts were not repeated. No application regression was established by these seven failures.

The browser checks confirm public landing, guest-only redirects, Back-to-home links and keyboard activation, logo behavior, logout to the landing page, and profile loading, retry and restricted states. Exact UTF-8 landing, login and signup titles passed. Both themes were exercised at mobile and desktop widths. The browser also verified absence of Reserved Cash and Realized Trading Performance. `WalletModel` still retrieves and returns `reservedBalance` (:67, :83), and `PortfolioModel` still computes realized P/L (:33–78) for consumers including `LeaderboardModel` (:111–119).

Backend production build passed. Focused backend suites reported 39 passed, including HTTP assertions for the new response headers. Scoped ESLint for the eight changed browser scripts passed. Git whitespace validation passed for tracked changes. No migrations, Docker acceptance reruns or Git index mutations occurred.

The focused pass leaves the existing environment configuration in use with both application processes running. The landing page returned HTTP 200 at [localhost:3000](http://localhost:3000/) and the backend returned the expected HTTP 401 on the unauthenticated identity endpoint at port 4000.

**Focused final Git submission verdict: NO-GO pending the sidebar acceptance decision and staging review.** The agreed deferrals remain limitations, and the strict Model exception mapping is a separate grading decision. Minimum path to submission is to resolve the test contract, rerun that script, and review the exact staging candidates while excluding local artifacts. The comprehensive audit below records its original results for comparison.

## Executive summary

The backend and frontend production builds and standalone TypeScript checks passed. All 208 ordinary automated tests passed. The disposable ledger suite passed all 11 reported tests after setting the test process timezone to UTC. A live, read-only Supabase OpenAPI request confirmed that the configured project advertises the expected Sprint 4 RPCs to the server credential. The previously verified deployment remains the evidence for hosted SQL assertions and exact grants.

Strict MVC is **PASS WITH LIMITATIONS**. The assigned feature paths keep persistence and financial authority in NestJS models or PostgreSQL. Several models emit Nest HTTP exceptions directly, and some SQL-backed domain logic and legacy shared calculations still need stronger regression evidence. No implementation or configuration was changed during this audit.

## Workspace and submission boundaries

- Repository root: `G:/projects/dhaka stock exchange simulator/dse-sprint3-integrated`.
- Branch `toha`, HEAD `a3fd897a6885a41728c7f81fc9cf7bc52d1cb470`, upstream `origin/toha`. Local tracking comparison: 30 ahead, 0 behind. No fetch or remote Git mutation was needed.
- Initial working tree had 44 tracked modifications, one tracked deletion and 107 untracked paths. The tracked changes were unstaged. The appendix records individual paths. This report adds one untracked document. A transient or diagnostic `frontend/debug.log` also appeared during validation. Its producer was not established and it must be excluded.
- `git diff --check` passed for tracked changes, with line-ending normalization warnings only. Git does not inspect untracked file contents in that command.
- `backend/.env` and `frontend/.env.local` exist, are ignored and are absent from the index. `backend/dist/` and `frontend/.next/` are ignored. Browser screenshots used a private temporary directory outside Git. Source checks found frontend API URL configuration and no direct frontend service-key or Supabase client references. The source scan covers common credential patterns and is not a guarantee against every secret format.
- Exclude `backend/proposals/sprint4-f17/sprint4-f17.rar`. It is an unexplained, untracked archive and its contents were not approved for submission. Exclude all captured CSVs, database dumps, any local logs/screenshots, credentials and temporary outputs. Preserve the external private captures in place. Checked-in capture *scripts* and rollback SQL are distinct from their private outputs.
- HEAD is the integrated baseline for ownership comparisons. Existing Sprint 1–3 code and upstream teammate changes at HEAD are not new delivery files. Working-tree shared edits in `holding.model.ts`, `portfolio.model.ts`, `trade.model.ts`, `comment.model.ts` and `market-sync.model.ts` need hunk-level attribution during review because they cross feature ownership.

## Feature completion matrix

| Feature | Implementation and observed evidence | Remaining coverage |
| --- | --- | --- |
| F1 Auth, profile and avatars | Session/refresh, logout, profile, avatar and MFA unit/integration coverage. Guest-route browser fixture isolates live auth. | Hosted user lifecycle, actual password-reset e-mail delivery, and newly issued and pre-existing signed Storage URLs were not exercised. |
| F2 Wallet | Backend fixture covers identity, AAL, cents, idempotency and safe error handling. Chart and wallet UI tests run separately. | Docker PostgreSQL wallet acceptance not rerun. |
| F9 Ledger | Backend unit coverage and 11/11 disposable PostgreSQL results under UTC. Existing pagination and database role checks exercised. | Default-timezone fixture needs to be made portable. |
| F16 Leaderboard | Shared Portfolio authority, all three sort keys, personal rank, deterministic tie behavior, error and incomplete-history handling in local tests. Live RPC advertised. | Exact deployed grants were not queried during this run. Cost at live account scale and attribution of historical holdings-only imports remain open. |
| F17 Admin | Local backend and dashboard tests exercise role/AAL, list/search, moderation, settings and audit. Hosted RPCs advertised. | Hosted mutation and last-active-admin race checks not rerun. Docker unavailable. |
| Competitions | Backend and browser fixtures exercise API authorization and the lifecycle interface. Reviewed SQL owns lifecycle, snapshots and standings. | Modified Dietz and transactional behavior were not independently rerun against Docker PostgreSQL. |
| Shared UI | Responsive Heritage landing, theme, profile menu, guest routing and wallet presentation reviewed. | See individual browser suite outcomes. No claim of exhaustive manual real-account validation. |

## MVC responsibility matrix

| Boundary | Actual responsibility and source |
| --- | --- |
| View | `frontend/app/login/use-login.ts`, `frontend/app/signup/signup-form.tsx`, `frontend/app/components/profile-menu.tsx`, `frontend/app/wallet/wallet-view.tsx`, `frontend/app/ledger/`, `frontend/app/leaderboard/leaderboard-view.tsx`, `frontend/app/admin/admin-view.tsx`, `frontend/app/competitions/competition-view.tsx`. Renders data and collects input. |
| View adapters and navigation | `frontend/lib/api.ts`, `profile-api.ts`, `ledger-api.ts:66`, `leaderboard-api.ts:27`, `admin-api.ts:66`, `competition-api.ts:39`, and `frontend/proxy.ts`. The Next guest-session route delegates token verification to Nest and manages a navigation cookie. |
| Controller and authorization | Nest controllers under `backend/src/controllers/`, DTO validation, `backend/src/auth.guard.ts:18`, `backend/src/roles.guard.ts:25` and `backend/src/wallet-mfa.guard.ts`. Views cannot authorize the API. No direct Supabase client, table access or financial algorithms were found in controller source. |
| Model and persistence | `backend/src/models/`, server-only Supabase client in `backend/src/config.ts:9`, and SQL functions/triggers under `backend/proposals/`. Model operations own session identity, data reads, financial calculations and persistence. SQL owns transactional invariants. No imports from controller classes or frontend rendering were found in models. |

### End-to-end traces

In each row, the database result travels back through its model and controller, then through the typed frontend adapter to the rendering view. The Next navigation mirror is supplementary and takes no part in financial, moderation or administrator authorization.

| # | Flow and evidence | MVC classification |
| --- | --- | --- |
| 1 | Login `use-login.ts` → `api.login` → `AuthController.login` and `LoginBody` (:34, :66) → `UserModel.logIn` (:39) → `AuthOperations.logIn` (:43) → Supabase Auth. MFA/security UI → profile API → `ProfileController.security` (:94) with `AuthGuard` → `UserModel.security` (:79) → `MfaOperations.security` (:160) → provider enrollment or `challengeAndVerify` (:193). Administrator routes check AAL2 in `RolesGuard`. | Fully compliant flow. Guest navigation mirror is an acceptable supporting abstraction. |
| 2 | Profile page or `ProfileMenu` → `profile-api.ts` → `ProfileController.get` and avatar handler (:78–89), `AuthGuard` → `UserModel` and `ProfileOperations.readProfile` (:16), `UserModel.avatarForViewer` (:101) and `AvatarOperations` → profiles and private Storage. Signed URLs are time-limited. | Fully compliant flow, with cache-header consistency finding below. |
| 3 | `SignupForm` → `api.signup` → `AuthController.signup` and `SignupBody` (:18–30, :56) → `UserModel.signUp` (:36) → `AuthOperations.signUp` (:24) → Supabase Auth → existing signup trigger invokes `create_wallet_for_new_user` → `f17_private.allocate_signup_capital` in `03_f17.up.sql:183`. Email confirmation can precede session creation. | Fully compliant. Trigger remains in persistence. |
| 4 | Wallet cash form → wallet adapter → `WalletController.deposit/withdraw` (:46, :56), DTO, `AuthGuard` and `WalletMfaGuard` → `WalletModel.deposit/withdraw/applyCash` (:124–153) → `wallet_apply`; database owns atomic ledger effect. | Fully compliant flow. |
| 5 | Ledger view → `ledgerApi` → `LedgerController` (:16–28), wallet MFA and no-store → `LedgerModel.readPage/readRecord` (:124, :160) → `ledger_read_page` (:20), with Model-owned cursor and response mapping. | Fully compliant flow. |
| 6 | `LeaderboardView` and hook → `leaderboardApi` → `LeaderboardController` (:6–11), auth and sort/limit validation → `LeaderboardModel.getLeaderboard` (:42) → service-only candidate RPC (:91) and `PortfolioModel.getPortfolio(...verifySource)` (:111). Server returns percentage, total P/L and equity rankings and personal rank. The view formats metrics and never re-ranks. | Fully compliant flow. Operational snapshot/scale limitation remains. |
| 7 | `AdminView` and `AdminManagement` → `adminApi` → `AdminController.overview/users` (:59–82), fresh role/AAL checks and no-store → `AdminModel.getOverview/findUsers` (:74, :84) → service-only `f17_admin_overview/f17_admin_users` with database actor verification. | Fully compliant flow. |
| 8 | Admin confirmation forms → `adminApi` → `AdminController` user patch/moderation (:104–124), DTO and role/AAL guards → `AdminModel.updateUser` (:96) → `f17_moderate/f17_remove_timeout`. SQL handles audit and last-admin protection. Fresh profile identity applies bans/timeouts to existing sessions. Comment-only write enforcement also lives in the database trigger at `03_f17.up.sql:158–169`. | Fully compliant flow. |
| 9 | Admin settings form → `adminApi` → `AdminController` settings (:127–137) → `AdminModel.getSettings/updateSettings` (:125–129) → settings RPCs; `f17_set_starting_capital` (:102) updates configuration for future signups and audits changes. | Fully compliant flow. |
| 10 | Admin and user competition components → `competitionApi` → `AdminCompetitionController` or `CompetitionController` (:45, :88), guards and DTOs → `CompetitionModel.change` (:37) → `f17_competition_write` (:129), which validates actor, lifecycle and entry eligibility. | Fully compliant flow. |
| 11 | Admin lifecycle actions and competition standings views → `competitionApi` → start/end and detail handlers (:56–76, :98) → `CompetitionModel.change/details` → `f17_competition_write/read`. SQL equity, Dietz and ranking functions (:82–128) and immutability triggers (:43–70) own scoring and final results. | Fully compliant flow. |

### Findings and minimum corrections

| Severity | Evidence and impact | Minimum correction and ownership |
| --- | --- | --- |
| Major, shared pre-existing security | `backend/src/controllers/account-summary.controller.ts:11–19` uses only `AuthGuard` despite its MFA comment and sends no explicit private/no-store header. F11 exposes its own financial-summary surface without the existing wallet step-up. | F11 owner should add the established wallet guard and header and exercise AAL1 denial/cache behavior. Approved deferral. |
| Minor, assigned/shared MVC | `backend/src/models/wallet.model.ts:1–9`, `leaderboard.model.ts:1` and `competition.model.ts:46–58` couple Model error handling to Nest HTTP exception types. Domain logic remains in the correct layer, but a strict reusable Model should not decide HTTP mappings. | On approval, introduce targeted domain failures and map them at a controller or exception filter. Avoid bulk file moves. |
| Minor, assigned auth response hygiene | `backend/src/controllers/auth.controller.ts:89–105` has no explicit private/no-store header for identity and token endpoints. `ProfileController.get` (:78) lacks the explicit header used by its neighboring avatar/security handlers (:84, :95). No cache disclosure was observed. | Add consistent explicit headers on auth and private profile responses and test response headers. |
| Major, shared financial integrity, deferred | `backend/src/models/portfolio.model.ts:68–78` reads a capped lifetime sell payload. F16 checks exact count and safely suppresses return/P&L when incomplete. F15 confirmation historically may leave holdings without reliable applied evidence. `backend/proposals/sprint4-f16/01_candidates.sql:12–18` excludes confirmed and durable cash-key imports, and cannot reliably see a holdings-only partial write. | Portfolio/F15 owners should implement complete aggregation and durable, atomic import confirmation, then reconcile historical data. |
| Minor, test harness | `backend/tests/database/ledger-db-fixture.cjs:17–25` uses zone-less fixture timestamps. In the default GMT+6 session the rows are on December 31 UTC, so `ledger-database.test.cjs:156–168` sees zero rows for January 1. SQL and fixture files are unchanged from the integrated baseline. | Pin UTC in the fixture or give timestamp literals explicit UTC suffixes. No production ledger correction indicated. |
| Operational, assigned F16 | `LeaderboardModel.getLeaderboard` (:42–76) calculates across candidates per request. Candidate paging and valuations do not share a single financial snapshot. | Measure representative load and document limits before broader rollout. Preserve current feature scope. |

Whole-project verdict is **PASS WITH LIMITATIONS**. The audited feature flows fit the distributed MVC structure. Shared F11/F15 defects and error-mapping coupling prevent an unqualified strict-compliance sign-off. Assigned-feature verdict is **PASS WITH LIMITATIONS**, with the same error-mapping boundary, auth cache hygiene and unresolved shared data dependencies. No critical MVC violation was found in the traced paths.

## Automated validation

| Check | Result |
| --- | --- |
| Runtime | Node 26.13.1 and npm 11.20.0 from `G:/nextjs/nodeJS-LATEST`. |
| Backend build and standalone TypeScript | Both passed. |
| Frontend build and standalone TypeScript | Both passed. |
| Ordinary backend automated tests | 116 passed, 0 failed, 0 skipped. |
| Ordinary frontend automated tests | 92 passed, 0 failed, 0 skipped. |
| PGlite | First run 9 passed, 2 reported failures (one assertion and its parent suite container). With `TZ=UTC`, 11 passed, 0 failed, 0 skipped, including the parent container. |
| Frontend scoped ESLint | Passed for admin, competition, leaderboard, login/signup, navigation middleware, auth card and navigation-session files. |
| Frontend full ESLint | 10 errors and 7 warnings, matching S4-06. |
| Dependency audits | Backend full and production-only and frontend full and production-only each returned zero advisories at all severities, exit 0 against the advisory registry. |
| Docker PostgreSQL | Not rerun. Docker client exists, but the engine named pipe was unavailable. F17, wallet and competitions Docker results are outside this run. |
| Git whitespace | Passed for tracked changes. |

## Hosted integration and security

The configured hosted endpoint returned HTTP 200 for its read-only REST OpenAPI document. The server credential could see `ledger_read_page`, `wallet_apply`, `f16_leaderboard_candidates`, `f17_admin_overview`, `f17_admin_users`, `f17_set_starting_capital`, `f17_moderate`, `f17_competition_read` and `f17_competition_write`. An advertised name establishes exposure to that credential. Exact function bodies, client effective grants, role inheritance and policy ownership require catalog verification. No production action RPCs were called.

The owner's previously reported migration and post-stage verification passed, including the avatar policy. Current SQL review confirms that the intended F17/competition private-object ACLs and F16 candidate grants are explicit. Fresh Nest identity resolution in `identity.operations.ts:13–47`, `RolesGuard:25`, wallet AAL checks and service-model authorization protect direct API requests. `03_f17.up.sql:158–169` applies comment restriction at INSERT and UPDATE. A logged-out or blocked user cannot obtain new avatar data from the protected handler. Previously signed URLs can remain usable until expiration. Wallet and ledger use private/no-store. The account-summary exception and auth/profile cache gaps are recorded above. No hosted data or settings were modified, and no credential or customer payload is included here.

## Browser regression results

Eight of 15 browser scripts passed. Seven exited nonzero. None were silently skipped. The fixture Nest endpoint used by the wallet script and the synthetic API for guest routes ran only on loopback. The project was already down at the start, and ports 3000, 3107, 3110 and 4000 had no listeners after the fixture was stopped.

| Script | Result |
| --- | --- |
| `admin-browser.cjs` | Pass: role/AAL gate, overview, search, filtering, paging, details, all moderation actions, settings, audit and four widths in the fixture. |
| `avatar-renewal-browser.cjs` | Pass: profile and edit variants, expiry and retry, both themes at 390 and 1440. |
| `chart-ux-browser.cjs` | Pass: chart interactions, ranges, exact values, keyboard/touch and compact/desktop themes. |
| `competition-browser.cjs` | Pass: admin access, forms, participation, success/error/empty and live/final presentation. Competition filter initializes to All and resets status and offset on creation in `competition-view.tsx:21,61–62`. |
| `guest-routes-browser.cjs` | Pass: guest-only pages, keyboard and logo home navigation, registration and confirmation, Back, reload, logout, recovery and session-expiry paths. |
| `heritage-landing-browser.cjs` | Pass: landing in each theme at 320, 375, 768, 1024 and 1440 pixels, theme keyboard/reload behavior and authenticated navigation. |
| `leaderboard-browser.cjs` | Pass: categories, ties, rank outside visible limit, live refresh and stale responses, auth failures, empty/ineligible/unavailable and four widths across both themes. |
| `profile-menu-browser.cjs` | Pass: loading, refresh, AAL-dependent navigation, timeout, denial, retry and stale-response handling. |
| `account-browser.cjs:273` | Failed waiting for `.account-sidebar`. The selector is absent from the current application source. Update the fixture to use the current sidebar structure, then rerun layout assertions. |
| `account-mvc-browser.cjs:624` | Failed expecting `/` after session expiration, while the app correctly navigated to `/login`. The assertion conflates expiry with explicit logout. Restore the login assertion with approval. |
| `ledger-browser.cjs:151` | Aborted on unmocked `/api/auth/me`. Matches the known fixture gap, and ledger rendering assertions did not complete. |
| `logout-browser.cjs:92` | Aborted on an unhandled API request. It intercepts all `/api/` traffic without accommodating the newer same-origin navigation mirror. Full normal/offline/timeout logout matrix remains unverified by this script. |
| `sidebar-browser.cjs:105` | Failed waiting for the legacy “Your capital, accounted for.” heading, which is absent from the current application source. Update the fixture's page-ready condition, then rerun navigation assertions. |
| `wallet-mfa-browser.cjs:220` | Aborted on unexpected `GET /api/alerts/unread`, a documented fixture gap. Backend wallet MFA tests still passed. |
| `wallet-premium-chart-browser.cjs:157` | Failed waiting for the removed chart-level theme toggle, a documented fixture gap. The shared switch remains covered separately. |

Passing suites support the tested layouts and interactions. This run does not establish that every page across the site is overflow-free, that all console entries are clean, or that authenticated pages never duplicate profile requests. Profile-menu request handling and stale-response deduplication were exercised by its focused browser fixture. The changing legacy fixture contracts above should be repaired and rerun before treating the browser gate as green.

## Previous-sprint regression and presentation

The passing unit suites exercise authentication, session refresh, recovery handling, wallet and ledger idempotency, profile/avatar renewal, shared Portfolio calculations, and browser-facing adapters. Stock and chart interaction, shared navigation, admin and competition rendering gain additional fixture coverage below. Hosted trading, live Stock/Watchlist/Alert CRUD, F15 personal-file import and live F7 scheduler activity were not executed. Shared market-sync scheduling remains in the code. Stale market data remains with its owner.

Source review confirms wallet presentation omits the Reserved Cash summary and Realized Trading Performance chart. Underlying available/reserved balance, realized P&L and leaderboard source logic remain in the backend. The Heritage switch uses theme preference persistence, and the guest routes retain their server guard, accessible home links and dashboard redirect rules. Browser and manual coverage are distinguished below.

## Known limitations and approved deferrals

- Lifetime realized P/L truncation and verified F16 safe unavailability.
- Historical holdings-only F15 partial imports and F15 confirmation atomicity.
- F11 wallet step-up/caching gap.
- Existing full lint failures and old browser fixture assumptions.
- Stale market data and scheduler ownership.
- Full database backup was explicitly deferred. Private configuration capture and rollback materials do not provide a complete recovery copy.

## Recommended staging manifest

Review explicit paths and hunks before staging. Suggested groups are dependency manifests and lockfiles, F17 canonical migrations plus fixtures, competition canonical SQL plus fixtures, F16 candidate SQL, deployment runbooks and reviewed SQL Editor copies, the corresponding Nest code/tests, the corresponding frontend code/tests and asset, then Sprint 4 documentation including this report. Stage the deliberate tracked theme stylesheet deletion with its replacement. Keep the archive, `frontend/debug.log`, captures, environment files and generated outputs excluded. Review shared model hunks with feature owners and confirm that every new browser script is portable or documented. No files were staged.

## Final verdicts

| Gate | Verdict | Evidence and next action |
| --- | --- | --- |
| MVC architecture compliance | **PASS WITH LIMITATIONS** | Correct authority boundaries in the eleven traced flows. Model HTTP exception coupling and shared authorization/financial findings remain. |
| Functional completion | **PASS WITH LIMITATIONS** | Both builds, both type checks and 208 ordinary tests passed. Eight browser scripts passed, seven failed. Docker database acceptance and selected live features were not rerun. |
| Security readiness | **PASS WITH LIMITATIONS** | Local guard tests, SQL contract review, hosted RPC visibility and zero current advisories. F11 step-up and caching remain deferred, and the deployment's exact permissions were not independently rechecked today. This is an internal presentation verdict. |
| Presentation readiness | **PASS WITH LIMITATIONS** | An isolated demonstration of guest navigation, F16, F17 and competitions is supported by passing browser fixtures. Use the existing manual demonstration checklist and verify a real authorized demo account and quote freshness separately. Application was already stopped and was left stopped. |
| Git submission readiness | **NO-GO** | Browser failures and full lint are visible, untracked archive and debug output must stay out, and explicit review of the staging candidates and mixed-ownership hunks remains. Approval is required before corrections or final submission. |

## Initial working-tree inventory

This inventory is relative to the repository root. Keep `docs/sprint4-final-integration-report.md` as an additional audit deliverable and omit the post-start `frontend/debug.log` from submission.

| Status | Path |
| --- | --- |
| Modified | `backend/package-lock.json` |
| Modified | `backend/package.json` |
| Modified | `backend/src/app.module.ts` |
| Modified | `backend/src/auth.guard.ts` |
| Modified | `backend/src/controllers/admin.controller.ts` |
| Modified | `backend/src/controllers/auth.controller.ts` |
| Modified | `backend/src/controllers/leaderboard.controller.ts` |
| Modified | `backend/src/models/admin.model.ts` |
| Modified | `backend/src/models/comment.model.ts` |
| Modified | `backend/src/models/holding.model.ts` |
| Modified | `backend/src/models/leaderboard.model.ts` |
| Modified | `backend/src/models/market-sync.model.ts` |
| Modified | `backend/src/models/portfolio.model.ts` |
| Modified | `backend/src/models/trade.model.ts` |
| Modified | `backend/src/models/user.model.ts` |
| Modified | `backend/src/models/user/auth.operations.ts` |
| Modified | `backend/src/models/user/identity.operations.ts` |
| Modified | `backend/tests/mvc-boundaries.test.cjs` |
| Modified | `frontend/app/admin/page.tsx` |
| Modified | `frontend/app/components/auth-card.tsx` |
| Modified | `frontend/app/components/profile-menu.tsx` |
| Modified | `frontend/app/components/site-header.tsx` |
| Deleted | `frontend/app/components/theme-toggle.module.css` |
| Modified | `frontend/app/components/theme-toggle.tsx` |
| Modified | `frontend/app/dashboard.tsx` |
| Modified | `frontend/app/leaderboard/page.tsx` |
| Modified | `frontend/app/login/page.tsx` |
| Modified | `frontend/app/login/use-login.ts` |
| Modified | `frontend/app/page.tsx` |
| Modified | `frontend/app/profile/profile.css` |
| Modified | `frontend/app/reset-password/reset-password-form.tsx` |
| Modified | `frontend/app/signup/page.tsx` |
| Modified | `frontend/app/signup/signup-form.tsx` |
| Modified | `frontend/app/wallet/wallet-view.tsx` |
| Modified | `frontend/lib/admin-api.ts` |
| Modified | `frontend/lib/api.ts` |
| Modified | `frontend/lib/leaderboard-api.ts` |
| Modified | `frontend/lib/profile-api.ts` |
| Modified | `frontend/lib/session-lifecycle.ts` |
| Modified | `frontend/lib/theme.ts` |
| Modified | `frontend/package-lock.json` |
| Modified | `frontend/tests/account-browser.cjs` |
| Modified | `frontend/tests/account-mvc-browser.cjs` |
| Modified | `frontend/tests/logout-browser.cjs` |
| Modified | `frontend/tests/wallet-mfa-browser.cjs` |
| Untracked | `backend/proposals/sprint4-competitions/01_up.sql` |
| Untracked | `backend/proposals/sprint4-competitions/02_verify.sql` |
| Untracked | `backend/proposals/sprint4-competitions/03_rollback.sql` |
| Untracked | `backend/proposals/sprint4-competitions/README.md` |
| Untracked | `backend/proposals/sprint4-competitions/acceptance.py` |
| Untracked | `backend/proposals/sprint4-f16/01_candidates.sql` |
| Untracked | `backend/proposals/sprint4-f16/acceptance.py` |
| Untracked | `backend/proposals/sprint4-f17/01_preflight.sql` |
| Untracked | `backend/proposals/sprint4-f17/02_capture.sql` |
| Untracked | `backend/proposals/sprint4-f17/03_f17.up.sql` |
| Untracked | `backend/proposals/sprint4-f17/04_verify.sql` |
| Untracked | `backend/proposals/sprint4-f17/05_wallet.rollback.sql` |
| Untracked | `backend/proposals/sprint4-f17/06_verify_rollback.sql` |
| Untracked | `backend/proposals/sprint4-f17/07_admin_backend.up.sql` |
| Untracked | `backend/proposals/sprint4-f17/08_admin_dashboard.up.sql` |
| Untracked | `backend/proposals/sprint4-f17/BACKEND.md` |
| Untracked | `backend/proposals/sprint4-f17/README.md` |
| Untracked | `backend/proposals/sprint4-f17/acceptance.py` |
| Untracked | `backend/proposals/sprint4-f17/access_contract.sql` |
| Untracked | `backend/proposals/sprint4-f17/fixture_functions.sql` |
| Untracked | `backend/proposals/sprint4-f17/fixture_schema.sql` |
| Untracked | `backend/proposals/sprint4-f17/hosted_function_contract.sql` |
| Untracked | `backend/proposals/sprint4-f17/sprint4-f17.rar` |
| Untracked | `backend/proposals/sprint4-f17/wallet_apply.keyed.sql` |
| Untracked | `backend/proposals/sprint4-preflight/MANUAL-BACKUP.md` |
| Untracked | `backend/proposals/sprint4-preflight/README.md` |
| Untracked | `backend/proposals/sprint4-preflight/STEP13C.md` |
| Untracked | `backend/proposals/sprint4-preflight/backup-shared-project.ps1` |
| Untracked | `backend/proposals/sprint4-preflight/managed-recovery-capture.sql` |
| Untracked | `backend/proposals/sprint4-preflight/owner-capture-split/01_routine_definitions.sql` |
| Untracked | `backend/proposals/sprint4-preflight/owner-capture-split/02_relation_acls.sql` |
| Untracked | `backend/proposals/sprint4-preflight/owner-capture-split/03_column_acls.sql` |
| Untracked | `backend/proposals/sprint4-preflight/owner-capture-split/04_protected_table_policies.sql` |
| Untracked | `backend/proposals/sprint4-preflight/owner-capture-split/05_trigger_definitions.sql` |
| Untracked | `backend/proposals/sprint4-preflight/owner-capture-split/06_role_memberships.sql` |
| Untracked | `backend/proposals/sprint4-preflight/owner-capture-split/07_api_role_paths.sql` |
| Untracked | `backend/proposals/sprint4-preflight/owner-capture-split/08_effective_table_grants.sql` |
| Untracked | `backend/proposals/sprint4-preflight/owner-capture-split/09_effective_column_grants.sql` |
| Untracked | `backend/proposals/sprint4-preflight/owner-capture-split/10_effective_sequence_grants.sql` |
| Untracked | `backend/proposals/sprint4-preflight/owner-capture-split/11_default_acls.sql` |
| Untracked | `backend/proposals/sprint4-preflight/owner-capture-split/12_sequence_acls.sql` |
| Untracked | `backend/proposals/sprint4-preflight/prepare_sql_editor.py` |
| Untracked | `backend/proposals/sprint4-preflight/read-only/01_environment.sql` |
| Untracked | `backend/proposals/sprint4-preflight/read-only/02_relations_columns.sql` |
| Untracked | `backend/proposals/sprint4-preflight/read-only/03_constraints_indexes_views.sql` |
| Untracked | `backend/proposals/sprint4-preflight/read-only/04_triggers_policies.sql` |
| Untracked | `backend/proposals/sprint4-preflight/read-only/05_functions_fingerprints.sql` |
| Untracked | `backend/proposals/sprint4-preflight/read-only/06_roles_defaults.sql` |
| Untracked | `backend/proposals/sprint4-preflight/read-only/07_effective_grants.sql` |
| Untracked | `backend/proposals/sprint4-preflight/read-only/08_settings_and_storage.sql` |
| Untracked | `backend/proposals/sprint4-preflight/read-only/09_finance_aggregates.sql` |
| Untracked | `backend/proposals/sprint4-preflight/read-only/10_migration_history.sql` |
| Untracked | `backend/proposals/sprint4-preflight/read-only/11_f17_assertions.sql` |
| Untracked | `backend/proposals/sprint4-preflight/read-only/12_owner_and_wallet_gates.sql` |
| Untracked | `backend/proposals/sprint4-preflight/read-only/13_storage_policy_path.sql` |
| Untracked | `backend/proposals/sprint4-preflight/sql-editor/00_owner_private_capture.sql` |
| Untracked | `backend/proposals/sprint4-preflight/sql-editor/00a_financial_input_grants.sql` |
| Untracked | `backend/proposals/sprint4-preflight/sql-editor/00b_verify_financial_input_grants.sql` |
| Untracked | `backend/proposals/sprint4-preflight/sql-editor/01_f17_base.sql` |
| Untracked | `backend/proposals/sprint4-preflight/sql-editor/02_verify_f17_base.sql` |
| Untracked | `backend/proposals/sprint4-preflight/sql-editor/03_f17_admin_backend.sql` |
| Untracked | `backend/proposals/sprint4-preflight/sql-editor/03a_verify_avatar_policy.sql` |
| Untracked | `backend/proposals/sprint4-preflight/sql-editor/04_f17_admin_dashboard.sql` |
| Untracked | `backend/proposals/sprint4-preflight/sql-editor/04a_verify_f17_admin.sql` |
| Untracked | `backend/proposals/sprint4-preflight/sql-editor/05_competitions.sql` |
| Untracked | `backend/proposals/sprint4-preflight/sql-editor/06_verify_competitions.sql` |
| Untracked | `backend/proposals/sprint4-preflight/sql-editor/07_f16_candidates.sql` |
| Untracked | `backend/proposals/sprint4-preflight/sql-editor/08_verify_f16.sql` |
| Untracked | `backend/proposals/sprint4-preflight/sql-editor/88_restore_financial_input_grants.sql` |
| Untracked | `backend/proposals/sprint4-preflight/sql-editor/89_disable_f16.sql` |
| Untracked | `backend/proposals/sprint4-preflight/sql-editor/90_disable_competitions.sql` |
| Untracked | `backend/proposals/sprint4-preflight/sql-editor/91_f17_wallet_rollback.sql` |
| Untracked | `backend/proposals/sprint4-preflight/sql-editor/92_verify_f17_wallet_rollback.sql` |
| Untracked | `backend/src/controllers/competition.controller.ts` |
| Untracked | `backend/src/models/competition.model.ts` |
| Untracked | `backend/tests/competition.test.cjs` |
| Untracked | `backend/tests/f17-admin.test.cjs` |
| Untracked | `backend/tests/leaderboard.test.cjs` |
| Untracked | `docs/sprint4-f16-backend.md` |
| Untracked | `docs/sprint4-f16-f17-plan.md` |
| Untracked | `docs/sprint4-known-issues.md` |
| Untracked | `docs/sprint4-manual-demonstration.md` |
| Untracked | `docs/sprint4-verify.sql` |
| Untracked | `frontend/app/admin/admin-management.tsx` |
| Untracked | `frontend/app/admin/admin-ui.tsx` |
| Untracked | `frontend/app/admin/admin-view.tsx` |
| Untracked | `frontend/app/api/guest-session/route.ts` |
| Untracked | `frontend/app/competitions/competition-view.tsx` |
| Untracked | `frontend/app/competitions/page.tsx` |
| Untracked | `frontend/app/components/guest-route.tsx` |
| Untracked | `frontend/app/components/theme-toggle.css` |
| Untracked | `frontend/app/dashboard/page.tsx` |
| Untracked | `frontend/app/heritage-landing.css` |
| Untracked | `frontend/app/heritage-landing.tsx` |
| Untracked | `frontend/app/leaderboard/leaderboard-view.tsx` |
| Untracked | `frontend/app/leaderboard/use-leaderboard.ts` |
| Untracked | `frontend/lib/competition-api.ts` |
| Untracked | `frontend/lib/guest-session-server.ts` |
| Untracked | `frontend/proxy.ts` |
| Untracked | `frontend/public/heritage-dhaka.webp` |
| Untracked | `frontend/tests/admin-browser.cjs` |
| Untracked | `frontend/tests/competition-browser.cjs` |
| Untracked | `frontend/tests/guest-routes-browser.cjs` |
| Untracked | `frontend/tests/heritage-landing-browser.cjs` |
| Untracked | `frontend/tests/leaderboard-browser.cjs` |
| Untracked | `frontend/tests/leaderboard.test.cjs` |
| Untracked | `frontend/tests/profile-menu-browser.cjs` |
