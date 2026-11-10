# Avatar security tests and visibility integration contract

Sprint 1 — Toha, 2026-11-09. Branch `toha`. Owner-only access remains enforced. The six existing Storage policies were not recreated or replaced. No shared Supabase request, migration, setting change, Docker command, cloud resource creation, commit or push occurred in this testing stage.

## Passed automated checks

Backend build: PASS. Command from backend: `npm run build`.

Automated suite: PASS, 37 tests. Command from backend: `node --test tests/profile-wallet.test.cjs tests/avatar-lifecycle.test.cjs`.

Avatar lifecycle tests use fabricated User A/User B UUIDs and mocked Supabase clients. They prove application control flow, not actual Storage RLS enforcement. Cases cover fresh owned paths for uploads/replacements, `upsert:false`, authenticated Storage clients rather than service upload bypass, owner deletion, cross-user/traversal/SVG paths, unauthenticated requests, invalid MIME/signature/base64/oversize inputs, failed upload/save cleanup, concurrent profile replacement and private cleanup failure reporting. Sentinel secret values in mocked error payloads are not returned in tested avatar responses. The signing response test checks an exact URL/expiry-only shape, excluding Auth/profile/wallet data. A local ephemeral NestJS HTTP test confirms an anonymous avatar-view request receives 401; it uses no Supabase connection.

This verifies the tested avatar response paths do not echo credentials; it is not a claim of exhaustive security scanning. The service key remains imported only by trusted backend configuration. No browser key or response field was added.

## Current endpoints and limits

- `POST /api/profile/avatar`: existing multipart image plus session refresh token. User/path are server-derived. Replacement uploads a fresh UUID filename, then saves the new owned path. Successful replacement currently retains the old private object; there is no automatic old-avatar garbage collection.
- `GET /api/profile/:profileId/avatar`: authenticated owner only, 300-second signed URL, `Cache-Control: private, no-store`. Other users are denied before target profile lookup. Return shape is `{avatarUrl, expiresIn}` only.
- `POST /api/profile/avatar/delete`: authenticated session and refreshToken body only. No target owner or object key is accepted. Reads the session owner's persisted path, validates ownership, compares-and-clears the same path and then removes it using the user session. A concurrent path change causes a safe retry error. Failed Storage removal returns `cleanupPending:true` after removing the profile link; it does not claim the object was deleted. The profile-edit page now has a Remove avatar button with browser confirmation, loading/error feedback, accurate cleanupPending messaging and profile refresh.

Profile and Storage are separate services: clearing the profile path and removing the file is not a distributed atomic transaction. Already-issued signed links may work until expiry when the file remains. Pending cleanup and old replacement files need a separately reviewed maintenance/retry procedure; none is silently run here.

Changed application files are Toha-owned `backend/src/models/user.model.ts` and `backend/src/controllers/profile.controller.ts`. New tests: `backend/tests/avatar-lifecycle.test.cjs`. Existing design and teammate modules remain unchanged.

## Pending live integration tests

All real Supabase Storage tests are PENDING, not passed. There is no designated disposable Supabase project or dedicated test-account pair. The earlier read-only bucket check confirmed private visibility, 2 MB and JPEG/PNG/WebP settings; this stage did not recheck or change the project.

Do not use student or administrator accounts. Do not run tests against shared Supabase. No Docker/local stack or cloud project is to be launched without a separate explicit approval.

### Environment requirements

The team can later choose a separate Supabase development project or an explicitly approved local Supabase stack. It needs Auth, Storage API, PostgreSQL/RLS, the reviewed profile schema/signup behavior, the existing six avatar policies and an existing private profile-avatars bucket configured for 2 MB JPEG/PNG/WebP. A plain PostgreSQL fixture cannot establish real Storage API MIME enforcement, JWT handling or signed-URL behavior.

Point an isolated NestJS test instance at that environment using server-only environment configuration. Do not repoint the normal/shared application. Store secrets in a local ignored environment file or approved secret manager; do not commit them or place service credentials in NEXT_PUBLIC variables. Use the test instance's correct frontend URL and recovery allowlist. No production keys or data should be copied.

### Secure account preparation

1. After the environment is approved and provisioned by the owner, create Test User A and Test User B using dedicated test email addresses controlled by the team. Use the test application's normal signup/email-confirmation flow so the actual reviewed triggers run. Never manually experiment on existing users.
2. Set distinct strong passwords locally, store them in an approved password manager and do not share passwords/tokens in chat, reports or Git. Keep both profiles at role=user. Do not use an administrator account for test actions.
3. Use separate browser profiles/private sessions for A and B. Let normal login obtain their sessions; do not paste access tokens into URLs or shell command lines. If an automated runner is approved later, supply sessions through ignored local secret files or the test runner's secret manager and redact logs.
4. Create an anonymous client with only the test project's publishable key and no user session. Never use service_role to simulate an ordinary user.

### Live acceptance procedure

| Action in the disposable environment | Expected | Status |
| --- | --- | --- |
| A uploads a valid image to A folder through NestJS | Owned UUID path, private object, profile path saved | PENDING |
| A requests own avatar URL | Only URL/expiry returned; short-lived signed URL displays image | PENDING |
| A replaces avatar | Fresh UUID path; no overwrite; old object retained as documented | PENDING |
| A deletes current avatar | Own profile link cleared and object removed, or honest cleanupPending response | PENDING |
| B uploads/deletes/overwrites A's path using B's authenticated Storage session | Denied by existing policies | PENDING |
| B asks NestJS for A's avatar | 403 while trading-profile visibility is absent | PENDING |
| B views own avatar | Allowed | PENDING |
| Anonymous asks NestJS for either avatar | 401 | PENDING |
| Anonymous requests unsigned private object URL | Denied | PENDING |
| A uploads malformed/nested/cross-user paths, SVG or >2 MB image | Rejected at applicable backend/Storage boundary | PENDING |
| Signed URL expires | Fresh uncached request after expiry fails | PENDING |
| Unrelated buckets and current profile UI | Existing behavior preserved | PENDING |
| Authorized cross-user trading-profile view | Not yet implementable; visibility contract below required | PENDING |

Private signed URLs are bearer links. A recipient can share a link until expiry; authorization at generation does not bind the URL to a later browser session. Do not log complete signed URLs in shared reports.

## Future cross-user visibility integration contract

No visibility rules are invented here. A future server-owned trading-profile module must implement an authoritative async decision equivalent to `canViewTradingProfile(viewerUserId, targetUserId)`. Its owner defines publication/privacy/blocking/suspension rules and relevant data; user_metadata, client flags, role labels or knowledge of a UUID are not substitutes.

The avatar flow will be: AuthGuard verifies viewer; validate target UUID; ask the visibility authority; deny on false/error/unavailable; read only avatar_path for an authorized target; verify path begins with that target's UUID and matches the supported image key; confirm bucket remains private; sign using trusted NestJS Storage client for 300 seconds; return only `{avatarUrl, expiresIn}` with no-store. Recheck authorization for every new link; do not cache one viewer's permission for another viewer.

Owners retain their current view/upload/delete rights. Cross-user approval applies ONLY to viewing: upload/replacement/deletion always derive owner from the authenticated session and never from the target profile parameter. Existing Storage policies can stay owner-only because authorized cross-user display is mediated by the trusted backend signer. Do not broaden direct Storage SELECT to every authenticated user.

The public profile projection must be separate from UserModel.findByToken/private /profile responses. Never return wallet balances/history, phone, email, last sign-in, MFA factors/assurance, avatar_path or service credentials to a trading-profile viewer. The avatar endpoint should expose only its URL/expiry projection. No teammate module, shared DI registration, visibility database column or policy change is needed until the owner supplies the actual contract and approves integration.

Required future tests: allowed A-to-B view only when authority says true; denial without existence/path leakage when false; fail-closed decision errors; no change to owner-only mutations; minimal response shape; changed/revoked visibility denies the next signing request; previous bearer URLs expire normally.
