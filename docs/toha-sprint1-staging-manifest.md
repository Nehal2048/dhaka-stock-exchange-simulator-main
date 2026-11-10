# Sprint 1 Toha recommended staging manifest

Prepared 10 November 2026. No files staged. All paths below are repository-relative. Review every staged diff before publication; never use `git add .`. This is a proposed manifest, not publication authorization.

## INCLUDE (95)

Application source, required tests/fixtures, sanitized owner-review SQL and MVC documentation. SQL files are archival/deployment/test source, not an instruction to rerun deployed migrations or Storage policies. The disposable runner depends on owner-review SQL, including the local Storage fixture policies. No captured live rollback output is included.

```text
.gitignore
backend/proposals/owner-review/00_preflight.sql
backend/proposals/owner-review/01_permissions.capture-rollback.sql
backend/proposals/owner-review/01_permissions.up.sql
backend/proposals/owner-review/01_permissions.verify.sql
backend/proposals/owner-review/02_avatar_policies.down.sql
backend/proposals/owner-review/02_avatar_policies.up.sql
backend/proposals/owner-review/02_avatar_policies.verify.sql
backend/proposals/owner-review/03_wallet.verify.sql
backend/proposals/owner-review/03_wallet_idempotency_and_signup.down.sql
backend/proposals/owner-review/03_wallet_idempotency_and_signup.up.sql
backend/proposals/owner-review/README.md
backend/src/auth.guard.ts
backend/src/controllers/auth.controller.ts
backend/src/controllers/profile.controller.ts
backend/src/controllers/wallet.controller.ts
backend/src/models/account-security-policy.ts
backend/src/models/account.types.ts
backend/src/models/auth.operations.ts
backend/src/models/avatar.operations.ts
backend/src/models/identity.operations.ts
backend/src/models/mfa.operations.ts
backend/src/models/profile-validation.ts
backend/src/models/profile.operations.ts
backend/src/models/user.model.ts
backend/src/models/wallet-access.operations.ts
backend/src/models/wallet.model.ts
backend/src/roles.guard.ts
backend/src/wallet-mfa.guard.ts
backend/tests/avatar-lifecycle.test.cjs
backend/tests/avatar-security-plan.md
backend/tests/database/exported-functions.sql
backend/tests/database/fixture.sql
backend/tests/database/wallet_disposable.py
backend/tests/mfa-removal.test.cjs
backend/tests/mvc-boundaries.test.cjs
backend/tests/profile-wallet.test.cjs
backend/tests/security-flow.test.cjs
backend/tests/wallet-cash.test.cjs
backend/tests/wallet-mfa.test.cjs
docs/toha-sprint1-mvc.md
docs/toha-sprint1-mvc.mmd
docs/toha-sprint1-staging-manifest.md
frontend/app/components/theme-toggle.module.css
frontend/app/components/theme-toggle.tsx
frontend/app/globals.css
frontend/app/login/login-form.tsx
frontend/app/login/use-login.ts
frontend/app/profile/account-fonts.ts
frontend/app/profile/edit/page.tsx
frontend/app/profile/edit/use-profile-editor.ts
frontend/app/profile/page.tsx
frontend/app/profile/private-avatar.tsx
frontend/app/profile/profile-shell.tsx
frontend/app/profile/profile.css
frontend/app/profile/security/page.tsx
frontend/app/profile/security/use-account-security.ts
frontend/app/profile/use-account-profile.ts
frontend/app/profile/use-private-avatar.ts
frontend/app/reset-password/reset-password-form.tsx
frontend/app/wallet/history/page.tsx
frontend/app/wallet/page.tsx
frontend/app/wallet/use-wallet-access.ts
frontend/app/wallet/use-wallet-cash.ts
frontend/app/wallet/use-wallet-data.ts
frontend/app/wallet/wallet-access-boundary.tsx
frontend/app/wallet/wallet-cash-form.tsx
frontend/app/wallet/wallet-chart-presentation.ts
frontend/app/wallet/wallet-history-chart.tsx
frontend/app/wallet/wallet-history-data.ts
frontend/app/wallet/wallet-view.tsx
frontend/lib/api.ts
frontend/lib/logout-state.ts
frontend/lib/profile-api.ts
frontend/lib/session-lifecycle.ts
frontend/lib/wallet-api.ts
frontend/tests/account-browser.cjs
frontend/tests/account-mvc-browser.cjs
frontend/tests/account-theme.test.cjs
frontend/tests/avatar-renewal-browser.cjs
frontend/tests/chart-ux-browser.cjs
frontend/tests/feature-loader.cjs
frontend/tests/logout-browser.cjs
frontend/tests/logout.test.cjs
frontend/tests/mfa-removal.test.cjs
frontend/tests/private-avatar.test.cjs
frontend/tests/profile-editor.test.cjs
frontend/tests/session-lifecycle.test.cjs
frontend/tests/sidebar-browser.cjs
frontend/tests/wallet-access.test.cjs
frontend/tests/wallet-api.test.cjs
frontend/tests/wallet-cash-form.test.cjs
frontend/tests/wallet-chart-presentation.test.cjs
frontend/tests/wallet-history.test.cjs
frontend/tests/wallet-mfa-browser.cjs
```

## EXCLUDE

```text
backend/.env
frontend/.env.local
frontend/.env
FEATURES.md
SPRINTS.md
.agents/
profile-wallet-handoff.md
backend/proposals/inspection-results/
backend/proposals/profile-wallet-inspection-summary.json
backend/proposals/profile-wallet-schema-evidence.json
backend/node_modules/
backend/dist/
frontend/node_modules/
frontend/.next/
frontend/next-env.d.ts
frontend/*.tsbuildinfo
local screenshots, logs and generated backups (none currently submission candidates)
```

The five explicitly protected evidence/workflow paths are ignored and untracked. Environment files and private specification documents stay local. `.env.example` is already tracked and contains only the localhost API URL. Do not delete local evidence.

## REVIEW (10)

Older proposals/audit documents/helper scripts may disclose internal schema details or superseded deployment advice; obtain an explicit publication decision. The legacy CSS module is documented as unused and is not needed by the active account shell. These files are not automatically approved for staging.

```text
backend/proposals/profile-avatar-storage.sql
backend/proposals/profile-security.sql
backend/proposals/profile-wallet-database-audit.md
backend/proposals/profile-wallet-effective-access.sql
backend/proposals/profile-wallet-inspection.sql
backend/proposals/wallet-idempotency-contract.md
backend/proposals/wallet-read-exact.sql
backend/scripts/profile-wallet-audit-export.py
backend/scripts/profile-wallet-inspect.cjs
frontend/app/profile/profile.module.css
```

## Publication gate

Finish owner manual acceptance, review the moderate development-tool advisories, confirm the remote base is current with a separately authorized fetch, and inspect an explicit staged allowlist. Do not execute migrations, live account operations, commit or push as part of preparing this manifest.

## Exact files changed by this security correction (14)

These are distinct from the complete Sprint 1 submission listed above.

```text
.gitignore
frontend/lib/session-lifecycle.ts
frontend/lib/api.ts
frontend/lib/profile-api.ts
frontend/app/profile/security/use-account-security.ts
frontend/app/wallet/use-wallet-access.ts
frontend/app/reset-password/reset-password-form.tsx
frontend/tests/session-lifecycle.test.cjs
frontend/tests/mfa-removal.test.cjs
frontend/tests/wallet-access.test.cjs
frontend/tests/wallet-api.test.cjs
frontend/tests/logout.test.cjs
docs/toha-sprint1-mvc.md
docs/toha-sprint1-staging-manifest.md
```

## Security correction validation

74 backend and 77 frontend tests passed. Both production builds, frontend lint/typecheck and whitespace checks passed. The original in-memory session-restoration probe passed with no credentials restored and zero external requests. Mocked Playwright logout, wallet-MFA and account-MVC suites passed in light/dark desktop/mobile layouts. An initial preview asset mismatch caused a browser timeout; restarting the temporary preview after the final build resolved it. No real Supabase mutation or database test execution occurred. The temporary preview was stopped after validation.

No privileged credential patterns were found in the 105 submission candidates. Existing moderate development-tool advisories and machine-specific browser-test paths remain documented limitations. Owner manual provider/UI acceptance and explicit publication approval remain outstanding. No staging, commit, push, fetch or branch change was performed.
