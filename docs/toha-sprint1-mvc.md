# BRACU CSE470 Sprint 1 - Toha architecture after targeted corrections

Date: 10 November 2026. Branch: `toha`. Scope: authentication, account/profile/avatar, MFA, wallet and chart features.

## Architecture verdict

This is a **distributed MVC-style architecture**, not traditional controller-rendered MVC. Next.js renders Views. Client hooks and API adapters coordinate HTTP requests, session storage and transient interaction state. NestJS controllers/DTOs and guards provide request and authorization boundaries. Backend Model operations own authoritative rules and persistence, including the approved PostgreSQL wallet RPC.

The corrected design separates minimal principal verification from profile/avatar hydration and turns UserModel into a compatibility facade over cohesive operations. The frontend does not become a security authority. Financial arithmetic, authorization and atomic ledger mutation remain server-side.

This is not a claim of a wholly framework-independent domain layer: application services retain NestJS HTTP exceptions for compatibility. Some short signup/recovery form submit handlers remain React container conventions. These are documented below rather than hidden by naming folders `models` or `controllers`.

## File-by-file responsibility map

Paths are repository-relative for portable SRS documentation. New feature files remain Toha-owned.

### Backend

| File | Layer / responsibility |
| --- | --- |
| `backend/src/controllers/auth.controller.ts` | Controller plus transport DTOs. Auth HTTP routing; `me` explicitly hydrates its existing full response; logout retains POST and its existing response. |
| `backend/src/controllers/profile.controller.ts` | Controller plus DTO/multipart handling. Explicit full profile read, editable-field request validation and owner-bound avatar/MFA delegation. |
| `backend/src/controllers/wallet.controller.ts` | Controller plus wallet DTO. Delegates owner ID from authenticated context; exposes access metadata separately from protected financial data. |
| `backend/src/auth.guard.ts` | Authentication infrastructure. Calls `resolveIdentity`, attaches only id/role/aal and bearer context. |
| `backend/src/wallet-mfa.guard.ts` | Wallet authorization infrastructure. Applies the server-owned wallet-access decision to balance, history, deposit and withdrawal endpoints. |
| `backend/src/roles.guard.ts` | Supporting role/AAL2 helper. Available but not currently applied to controller routes; not claimed as global administrator enforcement. |
| `backend/src/models/user.model.ts` | Model compatibility facade. Existing public methods remain; operations are composed without shared AppModule changes. `findByToken` remains the explicit full-profile compatibility method. |
| `backend/src/models/user/identity.operations.ts` | Model/application identity adapter. Verifies Auth user and JWT subject, reads only `profiles.role`, returns minimal id/role/aal; never accesses Storage. |
| `backend/src/models/user/account.types.ts` | Supporting account contracts and pure session-token result mapping. User response fields remain compatible. |
| `backend/src/models/user/auth.operations.ts` | Model/application operations for signup/login, sessions, refresh, logout, password recovery/update and email change. Session verification uses a minimal principal callback. |
| `backend/src/models/user/mfa.operations.ts` | Model/application MFA operations. Enrollment, challenge, ownership, mandatory-account restrictions, recent-AAL2 removal and post-removal recovery. |
| `backend/src/models/user/account-security-policy.ts` | Pure backend policy module. Explicit mandatory-MFA setting interpretation shared by wallet access and authenticator removal. |
| `backend/src/models/user/profile.operations.ts` | Model/profile read and update operations. Full profile/Auth metadata and signed-avatar hydration occurs only when explicitly requested; update allowlist and persistence remain owner-scoped. |
| `backend/src/models/user/profile-validation.ts` | Authoritative Model validation utilities for editable fields, phone and combined name. |
| `backend/src/models/user/avatar.operations.ts` | Model operations for private bucket checks, owned UUID paths, validated images, signing, upload/delete and compensation/cleanupPending. Unchanged by this correction. |
| `backend/src/models/user/wallet-access.operations.ts` | Model/application authorization policy. Server-verified JWT/user/factors/assurance plus centralized mandatory-account policy. |
| `backend/src/models/wallet.model.ts` | Financial Model/persistence boundary. Exact amounts, scoped reads and five-argument wallet_apply; unchanged financial logic. Trading settlement/reset remain disabled. |

### Frontend authentication and account

| File | Layer / responsibility |
| --- | --- |
| `frontend/app/login/page.tsx` | View route composition. |
| `frontend/app/login/login-form.tsx` | View fields, notices, errors and form events; delegates workflow to useLogin. |
| `frontend/app/login/use-login.ts` | Client coordinator for login/link handling, navigation and logout confirmation notices. |
| `frontend/app/signup/page.tsx` | View route composition. |
| `frontend/app/signup/signup-form.tsx` | View plus short existing signup submit coordinator and password-confirmation UX check. |
| `frontend/app/forgot-password/page.tsx` | View route composition. |
| `frontend/app/forgot-password/forgot-password-form.tsx` | View plus short existing recovery-request coordinator. |
| `frontend/app/reset-password/page.tsx` | View route composition. |
| `frontend/app/reset-password/reset-password-form.tsx` | View plus existing recovery-link/update coordinator; server remains authoritative. |
| `frontend/app/profile/page.tsx` | View route selecting ProfileOverview. |
| `frontend/app/profile/profile-shell.tsx` | View layout/navigation and overview rendering, including presentation-only profile-completion percentage. API loading is delegated to useAccountProfile. |
| `frontend/app/profile/use-account-profile.ts` | Client coordinator for profile loading/reload, errors and expired-session navigation. |
| `frontend/app/profile/edit/page.tsx` | View fields, local preview, confirmation and picture controls. |
| `frontend/app/profile/edit/use-profile-editor.ts` | Client request/state coordinator for profile and avatar operations. No privileged Storage access. |
| `frontend/app/profile/security/page.tsx` | View enrollment/challenge/removal/email controls and confirmation. |
| `frontend/app/profile/security/use-account-security.ts` | Client MFA/session coordinator; uses backend APIs, not browser-provided assurance as authority. |
| `frontend/app/profile/private-avatar.tsx` | View image/loading/retry rendering. |
| `frontend/app/profile/use-private-avatar.ts` | Client coordinator for bounded renewal/retry of private display links. |
| `frontend/app/profile/account-fonts.ts` | View configuration. |
| `frontend/app/profile/profile.css` | Active account-scoped View styling. |
| `frontend/app/profile/profile.module.css` | Retained legacy View styling, not imported by the active shell. |

### Frontend wallet and transport

| File | Layer / responsibility |
| --- | --- |
| `frontend/app/wallet/page.tsx` | View route composition. |
| `frontend/app/wallet/history/page.tsx` | View route composition for history mode. |
| `frontend/app/wallet/wallet-view.tsx` | View cards/history/filter controls. Reads and refresh requests delegate to useWalletData; display filtering is presentation-only. |
| `frontend/app/wallet/use-wallet-data.ts` | Client read coordination: useWalletData and useLedgerHistory. Neither owns financial eligibility or persistence. |
| `frontend/app/wallet/wallet-cash-form.tsx` | View inputs/review/confirmation/retry feedback. |
| `frontend/app/wallet/use-wallet-cash.ts` | Existing client logical-key, pending storage, timeout and replay coordinator; unchanged. |
| `frontend/app/wallet/wallet-access-boundary.tsx` | View reflecting backend eligibility and rendering the challenge or missing-factor guidance. |
| `frontend/app/wallet/use-wallet-access.ts` | Client coordinator for eligibility, authenticated challenge, refreshed tokens and server recheck. |
| `frontend/app/wallet/wallet-history-chart.tsx` | View SVG, exact-value selected panel and accessible list. Overview read coordination delegates to useLedgerHistory. |
| `frontend/app/wallet/wallet-history-data.ts` | View-supporting exact timestamp/BigInt ordering and range filtering; not a ledger calculator. |
| `frontend/app/wallet/wallet-chart-presentation.ts` | View-supporting scale/pixel/line/area formatting; exact event values are preserved. |
| Auth part of `frontend/lib/api.ts` | Supporting client HTTP/auth adapter. Captures bearer credentials before local clear and uses explicit POST logout. Shared request/company behavior is unchanged. |
| `frontend/lib/logout-state.ts` | Supporting client notice state. Persists only pending/revoked/local status, never credentials, and invalidates stale completion notices after login. |
| `frontend/lib/session-lifecycle.ts` | Supporting client session revision/ticket coordinator. Rejects superseded login, MFA and refresh responses; does not authorize users or replace backend MFA policy. |
| `frontend/lib/profile-api.ts` | Supporting HTTP/session adapter, including refresh-once and multipart avatar transport. |
| `frontend/lib/wallet-api.ts` | Supporting wallet HTTP/contracts/formatting adapter; preserves original financial request payloads. |

### Shared and verification infrastructure

- `backend/src/app.module.ts`, `config.ts`, `main.ts`: dependency registration/provider/bootstrap infrastructure; unchanged.
- `frontend/app/layout.tsx`, `globals.css`, `components/auth-card.tsx`, `components/site-header.tsx`, `components/theme-toggle.tsx`, `components/theme-toggle.module.css`, `frontend/lib/theme.ts`: shared View/theme support; unchanged in this correction.
- `backend/tests/**`, `frontend/tests/**`: regression and isolated browser infrastructure, not runtime Models/Controllers.
- `backend/tests/database/**`, `backend/scripts/**`, `backend/proposals/**`: database verification/deployment/audit infrastructure. No database execution belongs to this correction.
- PostgreSQL wallet_apply and signup triggers: deployed Model/persistence subsystem. Their SQL artifacts are not NestJS controllers.
- This document and `docs/toha-sprint1-mvc.mmd`: current architecture/SRS documentation.

## Principal versus profile dependencies

AuthGuard calls `UserModel.resolveIdentity` -> IdentityOperations -> Auth.getUser/getClaims + `SELECT role FROM profiles`. The profile role remains a trusted database value, not user_metadata. A role query is intentional authorization data; full profile, email/phone/location and avatar signing are excluded from this path.

`GET /profile` and `GET /auth/me` explicitly call the retained `findByToken` facade, which delegates full read/hydration to ProfileOperations. These responses keep their existing User shape. Other current principal consumers use id/role/aal; teammate controllers continue receiving the id they require.

AuthOperations.session uses minimal identity and checks the setSession user's ID. MfaOperations and AvatarOperations receive session functions. Callback composition preserves facade/test substitution without importing the facade into lower modules or sharing a mutable Supabase session.

## Authentication and logout

- Signup/login/recovery requests follow View -> coordinator/adapter -> AuthController/DTO -> AuthOperations -> Supabase Auth -> response/session feedback.
- Password reset still redirects to `/reset-password`, validates the session server-side and requires enrolled MFA under the existing policy. Supabase remains the sole password store.
- The logout defect is corrected: the client explicitly sends **POST /auth/logout**. The request captures the existing bearer header before browser access/refresh tokens are removed.
- AuthGuard verifies only the principal; AuthController.logout delegates through UserModel to the existing `auth.admin.signOut(accessToken, 'local')` operation. Backend response/status semantics are unchanged.
- Browser credentials are cleared immediately even offline. A bounded eight-second confirmation wait distinguishes pending, confirmed server revocation and local-only/unconfirmed sign-out. A failed/expired/network request is never described as confirmed revocation. Login invalidates stale completion notices. A refresh response is discarded if its original refresh credential has been cleared or superseded, preventing logout/session replacement from being undone by a late response.
- Confirmed logout does not imply already issued access JWTs expire immediately; the existing backend expiry caveat is preserved in the user feedback.

```mermaid
sequenceDiagram
    participant V as Header / Login View
    participant A as Auth adapter / logout notice
    participant C as AuthGuard / AuthController
    participant M as UserModel / AuthOperations
    participant S as Supabase Auth
    V->>A: Log out
    A->>C: POST /auth/logout with current bearer
    A->>A: Clear local credentials immediately
    C->>M: Verify principal, revoke presented session
    M->>S: Existing local-scope signOut
    alt confirmed success
        S-->>M: Revocation result
        M-->>C: Success
        C-->>A: Existing success response
        A-->>V: Server revocation confirmed; JWT expiry caveat
    else error, offline or timeout
        A-->>V: Local sign-out; server revocation unconfirmed
    end
```

## MFA policy and wallet enforcement

`parseMfaRequirement`: unset and literal `false` mean optional for ordinary users; literal `true` means required; every other value is invalid and fails closed as mandatory. Administrator/unknown roles cannot opt out. No environment value is changed by this implementation.

Ordinary users without verified MFA retain optional behavior. WalletAccessOperations checks the actual user, validated JWT subject/AAL, verified factors and Supabase next/current assurance. WalletMfaGuard protects balance, history, deposits and withdrawals. The eligibility endpoint returns metadata only. AAL2 wallet navigation does not apply the ten-minute removal freshness limit.

MfaOperations preserves owner-scoped factor listing, verified-factor AAL2 and recent TOTP AMR checks, and blocking of verified-factor self-removal for mandatory/admin accounts. Unenrollment still uses authenticated MFA.unenroll, never an admin deletion. Session/factor refresh and reauthentication fallback remain intact.

```mermaid
sequenceDiagram
    participant V as WalletAccessBoundary
    participant H as useWalletAccess / HTTP adapter
    participant N as Nest request boundary
    participant P as Identity / WalletAccess operations
    participant S as Supabase Auth
    V->>H: Open wallet
    H->>N: GET /wallet/access
    N->>P: Minimal principal and server policy checks
    P->>S: Verified user/JWT/factors/assurance
    alt verified factor with AAL1
        N-->>V: Challenge metadata; no financial data
        V->>H: Current six-digit code
        H->>N: POST /profile/security, verify
        N->>S: Authenticated challengeAndVerify via MfaOperations
        S-->>N: Verified session via MfaOperations
        N-->>H: Session tokens
        H->>H: Save tokens and recheck server eligibility
    end
    H->>N: GET balance/history
    N->>P: AuthGuard then WalletMfaGuard
    N-->>V: Authorized financial response only
```

## Financial flow and chart authority

```mermaid
sequenceDiagram
    participant V as WalletCashForm
    participant H as useWalletCash / adapter
    participant C as Guards / DTO / WalletController
    participant M as WalletModel
    participant D as PostgreSQL wallet_apply
    V->>H: Confirm logical transaction
    H->>H: Persist original payload/key before dispatch
    H->>C: POST amount and idempotency key
    C->>C: Authenticate and enforce wallet AAL2 policy
    C->>M: Trusted session owner ID
    M->>D: Existing five-argument RPC
    D->>D: Lock wallet; replay or validate and apply atomically
    D-->>M: Original immutable ledger result
    M-->>C: Mapped transaction result
    C-->>H: Existing JSON response
    H->>C: Refresh authorized balance/history
    H-->>V: Confirmation and refreshed display
```

Financial Model/RPC rules are unchanged: exact positive cents and limits, original-result replay, mismatched-key rejection, insufficient-funds protection, reservations and balance/ledger consistency. Trading/reset remain unavailable under separate contracts. New-signup capital is governed by the already approved database trigger, not by browser code.

Chart transforms sort actual snapshots with BigInt IDs/microseconds, select ranges and map balances to pixels. They do not compute authoritative wallet cash, settle trades, reconcile ledgers or invent returns. Client amount/name/image checks provide feedback; backend and database rules remain authoritative.

## Profile and avatar flow

Profile View -> useProfileEditor -> profileApi -> AuthGuard/ProfileController -> ProfileOperations validation/update -> owner-scoped PostgreSQL -> response -> View.

Avatar selection/preview makes no Storage mutation. Explicit Save/Remove confirmation invokes the existing backend contract. AvatarOperations validates the authenticated owner, private bucket, UUID path, image type/signature/2 MB limit; performs authenticated upload/delete and scoped profile updates; and preserves compensation/CAS cleanupPending behavior.

PrivateAvatar uses usePrivateAvatar to renew signed display URLs with a bounded retry budget. Authorized image bytes are fetched directly from Storage through the signed capability URL; no service-role credential is exposed to the frontend. Older orphan files are not automatically deleted. Cross-user visibility remains pending its separate trading-profile contract.

## Component/dependency diagram

```mermaid
flowchart LR
    subgraph Next[Next.js View layer]
        V[Account and auth Views]
        H[Feature coordination hooks]
        A[HTTP/session adapters]
        V --> H --> A
    end
    subgraph Nest[NestJS request boundary]
        G[AuthGuard / WalletMfaGuard]
        C[Controllers / DTOs]
        G --> C
    end
    subgraph Model[Backend Model subsystem]
        F[UserModel facade]
        I[Identity operations]
        O[Auth / MFA / Profile / Avatar operations]
        P[Wallet access / shared account policy]
        W[WalletModel]
        F --> I
        F --> O
        F --> P
    end
    A --> G
    G --> F
    C --> F
    C --> W
    I --> S[Supabase Auth / database]
    O --> S
    O --> T[Private Storage]
    P --> S
    W --> D[PostgreSQL wallet_apply / tables]
    C -->|JSON response| A
    A --> H --> V
    V -. signed image GET .-> T
```

## UML class diagram

The backend class diagram below describes actual classes; AccountSecurityPolicy is explicitly marked as a pure function module. React functions/hooks and PostgreSQL functions are not misrepresented as TypeScript classes. RolesGuard is an available helper, not a claim of global enforcement.

```mermaid
classDiagram
    class AuthController {
        +signup()
        +login()
        +me()
        +logout()
        +refresh()
        +resetPassword()
    }
    class ProfileController {
        +get()
        +updateProfile()
        +security()
        +avatar()
        +deleteAvatar()
        +avatarForViewer()
    }
    class WalletController {
        +access()
        +getWallet()
        +getCashHistory()
        +deposit()
        +withdraw()
    }
    class AuthGuard {
        +canActivate()
    }
    class WalletMfaGuard {
        +canActivate()
    }
    class RolesGuard {
        <<AvailableHelper>>
        +canActivate()
    }
    class UserModel {
        <<CompatibilityFacade>>
        +resolveIdentity()
        +findByToken()
        +session()
        +security()
        +removeAuthenticator()
        +walletAccess()
    }
    class IdentityOperations {
        +resolve()
    }
    class AuthOperations {
        +signUp()
        +logIn()
        +session()
        +refresh()
        +logout()
        +resetPassword()
        +changeEmail()
    }
    class MfaOperations {
        +security()
        +removeAuthenticator()
    }
    class ProfileOperations {
        +readProfile()
        +updateProfile()
    }
    class AvatarOperations {
        +avatar()
        +deleteAvatar()
        +avatarForViewer()
    }
    class WalletAccessOperations {
        +inspect()
    }
    class AccountSecurityPolicy {
        <<PureFunctionModule>>
        +parseMfaRequirement()
        +mandatoryMfa()
    }
    class WalletModel {
        +getWallet()
        +getCashHistory()
        +deposit()
        +withdraw()
        -applyCash()
    }
    class SupabaseClient {
        <<ExternalSDK>>
        auth
        storage
        +from()
        +rpc()
    }
    AuthController --> UserModel
    AuthController ..> AuthGuard : selected authenticated routes
    ProfileController ..> AuthGuard
    ProfileController --> UserModel
    WalletController --> UserModel : access metadata
    WalletController --> WalletModel : financial operations
    AuthGuard --> UserModel : resolveIdentity only
    WalletMfaGuard --> UserModel : walletAccess
    WalletController ..> AuthGuard
    WalletController ..> WalletMfaGuard
    UserModel *-- IdentityOperations
    UserModel *-- AuthOperations : identity/session callbacks
    UserModel *-- MfaOperations : identity/session callbacks
    UserModel *-- ProfileOperations
    UserModel *-- AvatarOperations : session callback
    UserModel *-- WalletAccessOperations
    MfaOperations --> AccountSecurityPolicy
    WalletAccessOperations --> AccountSecurityPolicy
    IdentityOperations --> SupabaseClient
    MfaOperations --> SupabaseClient : authenticated session callback
    AuthOperations --> SupabaseClient
    ProfileOperations --> SupabaseClient
    AvatarOperations --> SupabaseClient
    WalletAccessOperations --> SupabaseClient
    WalletModel --> SupabaseClient

```

## Remaining limitations and assessment

- This is distributed MVC-style, not controller-rendered traditional MVC or a completely framework-independent domain architecture.
- Backend application operations retain NestJS HTTP exceptions to preserve response codes/messages. Pure account policy and contracts have no HTTP dependency. A complete domain-error/filter conversion would touch multiple stable services and tests; it was deliberately not bundled into this targeted pass. Severity: low for conventional NestJS application services, medium under a rubric requiring entirely transport-neutral Models.
- Signup/forgot/reset forms retain short request coordinators. They contain no privileged persistence or authoritative financial/authorization rule. Further passive-View extraction is optional low-severity work, not a reason to rewrite functioning screens.
- Signed-avatar renewal still obtains its link through the full profile read contract. It is owner-scoped and explicit, but a dedicated avatar-only adapter could reduce response scope in a future small pass.
- A future dependency-injected operations layer could replace composed operation objects. It is not required for MVC and would require shared wiring approval.
- Browser/provider tests use synthetic accounts and mocked external mutations. Actual Supabase revocation, token lifecycle and live MFA/Storage acceptance remain owner-controlled manual checks.
- Historical data remains capped at the existing 500-entry API limit. No database/RLS/function changes or live financial/Auth mutations occur in this correction.
- Publication requires owner manual acceptance; automated success is not permission to commit, push, merge or open a PR.

## Validation record

Commands: backend build and isolated Node tests; frontend build, lint, typecheck and isolated Node tests; Playwright account/MFA/wallet/logout/avatar/theme scenarios; git diff --check. Correction validation: 74 backend and 67 frontend isolated tests passed; both production builds, frontend lint and typecheck passed. Playwright passed confirmed/offline/error/timeout logout, actual local controller invocation, AAL1 denial/AAL2 access, session recovery, wallet retries, profile/avatar, chart, sidebar and light/dark desktop/mobile regressions. All provider mutations were mocked. The final whitespace/protected-file checks and owner manual acceptance status are reported in the task handoff; historical pre-refactor counts are not represented as current validation.

## Session lifecycle security correction

Session-changing requests capture a shared client revision before dispatch. Logout, link-token replacement, newer login/signup and newer MFA requests invalidate earlier tickets. Responses are accepted only for their originating revision. Normal refresh preserves the active revision; an accepted replacement/elevation advances it, preventing an older refresh from downgrading the session. Profile retries are bound to the initiating revision. Delayed password-reset completion cannot sign out a newer account. These are client coordination safeguards; NestJS/Supabase remain authoritative for identity, AAL and permissions. No live provider mutation is used in regression tests.
