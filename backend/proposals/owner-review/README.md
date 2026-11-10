# Disposable PostgreSQL execution results

2026-11-09, branch toha. The owner approved Docker and the prepared --run-disposable suite. Final expanded run PASSED and its randomly named, label-checked container was removed. A final docker ps -a query for the test label returned no containers. No shared Supabase connection, .env loading, published port, persistent volume, production data, commit or push was used. Docker Desktop remains running; no unrelated container or Docker state was stopped/removed.

The PostgreSQL 17 image ran with network=none and its data directory on tmpfs. The runner asserts those settings before loading fixtures. Storage policies in this test are local PostgreSQL fixture policies only; existing shared policies were untouched. This is not a full Supabase Storage API/JWT integration test.

## Failures found and corrected locally

1. First attempt: pg_isready briefly saw the initialization server before it restarted; fixture connection failed with missing socket. Runner now waits for the PostgreSQL initialization-complete log marker plus readiness. Container cleanup passed.
2. Second attempt: the permission migration failed with ambiguous privilege reference (PL/pgSQL variable versus snapshot column). Qualified both snapshot queries as b.privilege/b.object_oid/b.allowed. Transaction aborted and container cleanup passed. The corrected proposal then passed the initial and expanded suites.

## Final test results

| Executed check | Result |
| --- | --- |
| Network disabled, no ports, tmpfs-only mounts | PASS |
| Fixture and original signup provisioning | PASS |
| Inherited SELECT causes full ACL rollback | PASS |
| Inherited MAINTAIN causes full ACL rollback | PASS |
| Missing service-role CRUD causes full ACL rollback | PASS |
| Unsafe provisioning SECURITY INVOKER rejected | PASS |
| Permission up checks: full SELECT/column matrix, MAINTAIN, service-role preservation, provisioning/RLS snapshots | PASS |
| Exact normalized table/column ACL restoration including grantors/options | PASS |
| Permission rollback and reapplication | PASS |
| Wallet migration application | PASS |
| Existing legacy balance remains unchanged | PASS |
| Future signup receives 100,000 once | PASS |
| Duplicate initial-credit insert rejected | PASS |
| Service-only keyed RPC; client and legacy RPC access denied | PASS |
| Original-result replay after independent transactions | PASS |
| Timezone-independent original replay | PASS |
| Amount/type/note mismatch rejected | PASS |
| Same key under different users stays isolated | PASS |
| Sixteen concurrent same-key requests post once and return same result | PASS |
| Concurrent independent keys | PASS |
| Concurrent withdrawals cannot overdraw | PASS |
| Successful old withdrawal replays after funds exhausted | PASS |
| Zero/negative/sub-cent/NaN/infinite/oversized amounts rejected | PASS |
| Buy/sell/reset/manual initial-capital and empty key rejected | PASS |
| Reserved cash cannot be withdrawn | PASS |
| Own-profile SELECT and cross-user denial | PASS |
| Forced ledger insertion error rolls back wallet and key | PASS |
| Client role promotion denied | PASS |
| Avatar own-folder insert, cross-user read/insert denial, anonymous denial | PASS |
| Exact signed-ledger reconciliation and cash/reservation equality | PASS |
| Historical NULL keys remain valid/readable | PASS |
| Wallet migration rollback leaves all balances unchanged | PASS |
| Run-scoped labelled container cleanup | PASS |

## Readiness for separate owner approvals

**Permission migration: READY for separate owner review/approval.** Use the corrected 01 up file. Freshly capture rollback with capture_ready=true and rerun read-only preflight against the current project before applying manually. The disposable fixture tested PostgreSQL 17; actual Supabase role inheritance, ACL drift and installed environment are still guarded by preflight, not assumed identical.

**Wallet migration: READY for separate owner review/approval, conditional on team confirmation of 100,000 BDT future capital.** Review the bundled 03 up transaction, current definitions/owners/indexes and rollback. Apply only after a separate explicit approval, during the documented signup/writer maintenance window. Existing balances are not recredited. No shared migration was executed by this approval to test.

Residual limits: not an exhaustive matrix of every malformed role/ACL graph; owner/grantor/grant-option preflight restrictions remain conservative and must pass on the target. Full Supabase Auth/Storage HTTP integration, real two-user JWT tests, frontend monetary API wiring and all-in-one trading/reset settlement are not covered by this PostgreSQL fixture. Existing application monetary operations remain disabled. The suite used postgres:17, not an explicitly pinned Supabase 17.11 build.

The historical planning sections below remain for context; their earlier statements that disposable execution is pending are superseded by this execution-results section.

---

# Revised PostgreSQL 17 permission review

The 01 permission files now target PostgreSQL 17.x (owner reported 17.11). They are **ready for disposable testing, not approved for shared execution**. SQL has been statically reviewed but not parsed/executed by PostgreSQL in this stage. No Docker instance, database connection or migration was run.

Changes: all eight table privileges including MAINTAIN are verified; every real column is checked for SELECT/INSERT/UPDATE/REFERENCES. The only expected client read is authenticated SELECT on profiles (still constrained by unchanged RLS). service_role retains its exact before/after effective eight-privilege matrix and must have all required CRUD permissions. Three provisioning functions must exist, remain postgres-owned SECURITY DEFINER, and keep their definitions/configuration/ACLs; their owner retains tested SELECT/INSERT/UPDATE rights. RLS policies are snapshotted and compared within the transaction. All unexpected results raise exceptions before COMMIT.

Rollback boundary: capture requires a dedicated postgres session and postgres-owned tables, PostgreSQL 17, owner-origin ACL grants and no client grant options. Non-owner grantors/downstream grant chains are conservatively rejected instead of replayed in an arbitrary order. Capture now returns rollback_sql, capture_ready and readiness; save a fresh rollback only when capture_ready=true and rollback_sql is non-NULL. Previously saved rollback output should be replaced with this revised capture after inspection. Generated SET LOCAL ROLE statements use postgres only under this boundary. The migration repeats these grant-graph checks and uses RESTRICT, never CASCADE. New grants after capture are deployment drift; recapture immediately before an approved migration in a controlled permission-maintenance window. Rollback restores direct grants, not role memberships or external changes.

Disposable permission test plan (requires separate approval before running):

1. Use PostgreSQL 17 in a wholly disposable environment, with representative Supabase roles, RLS, all three postgres-owned SECURITY DEFINER functions, explicit table/column ACLs and fixture data. No student accounts/shared URL/real credentials. Existing prepared Docker runner now targets postgres:17 but remains unexecuted.
2. Capture rollback and baseline normalized table/column ACLs, service-role privilege matrix, functions, RLS policies and row contents. Require capture_ready=true. Apply only 01 up first; check all 48 table checks against expected values and all column checks including SELECT/REFERENCES; verify service/function/RLS/data snapshots unchanged.
3. Execute generated rollback in the disposable environment; compare normalized ACLs including grantors/options to baseline, then reapply up. Do not infer exact restoration from a single true privilege check.
4. Negative fixtures: wrong server major, wrong operator/session, wrong table/function owner, missing SECURITY DEFINER, RLS disabled, missing service CRUD, inherited client SELECT/write/MAINTAIN, explicit column grants, non-owner grantor, client grant option/downstream grants. Each must be rejected or safely revoked as appropriate; on rejection compare before/after snapshots to confirm total transaction rollback.
5. Exercise authenticated own-profile SELECT and denied cross-user SELECT, denied client profile/wallet/history writes and wallet reads; verify trusted-backend profile edit/wallet read and signup-trigger provisioning in the disposable environment. Do not run write verification on shared Supabase.
6. Only after this passes: review the current capture/preflight outputs and ask for explicit approval of 01 up. Capital/idempotency migration 03 remains a separate approval and is not enabled by permission hardening.

Startup scripts inspected (unchanged): backend npm run start:dev builds and starts TypeScript/API watchers, loading backend/.env; frontend npm run dev starts Next.js. Default ports are backend 4000 and frontend 3000. Frontend API defaults to http://localhost:4000/api, and backend FRONTEND_URL defaults to http://localhost:3000. Keep backend Supabase secret server-only. UI actions affect whichever Supabase project backend/.env references; these are normal development servers, not an isolated/offline test environment.

---

# Current owner review status

Updated 2026-11-09. The six avatar policies already exist and the latest completed read-only check found profile-avatars private. **Do not execute the 02 avatar up/down policy files or recreate/replace those policies.** Those files below are historical proposals, not pending actions. Cross-user signing remains denied until a server-owned trading-profile visibility contract exists.

The profile-edit UI now includes confirmed deletion through POST /api/profile/avatar/delete, a removing state, request-error handling and explicit cleanupPending feedback. Successful deletion refreshes the profile. Existing upload/replacement and approved themes remain unchanged. Older private objects from replacements are not automatically removed; failed deletion cleanup can also leave an unlinked private object. No automatic cleanup was run.

## Wallet actions requiring approval

1. **Read-only preflight:** run 00_preflight.sql, 01_permissions.verify.sql, 03_wallet.verify.sql and the effective-access checks. Review current function owners/definitions, effective grants, duplicate initial entries and exact ledger/reservation consistency. No mutation is authorized by running these queries.
2. **Rollback capture:** run 01_permissions.capture-rollback.sql read-only and save the generated rollback SQL privately before considering hardening. Preserve fresh original function definitions and ACLs too. Stop and revise if the database has drifted from the reviewed export.
3. **Approve least privilege:** after review, authorize manual execution of 01_permissions.up.sql. It removes unnecessary PUBLIC/anon/authenticated privileges from profiles/wallets/wallet_transactions, preserving authenticated own-profile SELECT and trusted backend access. Verify with 01_permissions.verify.sql. This does not modify monetary balances.
4. **Confirm capital policy with the team:** exported current signup capital is 1,000,000 BDT; the proposal changes FUTURE signups to 100,000 BDT. Existing wallet balances and ledger entries must remain untouched.
5. **Approve a separate disposable test environment before money SQL:** no Docker or cloud resources will be started without approval. Execute the prepared wallet mutation/concurrency suite only in that environment. Tests must cover original-response replay after later activity, changed-payload rejection, simultaneous duplicate requests, independent keys, insufficient funds/reservations, induced ledger-failure rollback, initial-credit uniqueness and exact reconciliation. These database tests remain PENDING, not passed.
6. **Only after tests pass and explicit migration approval:** manually execute 03_wallet_idempotency_and_signup.up.sql as ONE transaction during a brief signup/writer maintenance window. It reuses existing columns/reference/key indexes, adds only missing initial-credit uniqueness, installs the keyed overload, disables unkeyed writes and updates the existing future-signup function. Do not apply its component statements piecemeal. Then run 03_wallet.verify.sql.
7. **Rollback requires its own decision:** use the saved privilege rollback if necessary; 03_wallet_idempotency_and_signup.down.sql restores the exported legacy unkeyed helper and 1,000,000 future-signup policy without changing balances. That reintroduces known risks, so it is not an automatic fallback.

Deposits, withdrawals, reset and trade cash writes stay disabled. No SQL proposal has been runtime-validated or applied by this stage. This UI change does not enable monetary controls. All shared database writes, migrations, Docker/cloud launches and Git publishing remain prohibited without the required approval.

The detailed historical proposal rationale follows. Where it conflicts with this current status (particularly avatar policy creation), this current status takes precedence.

---

# Owner review — next safe Sprint 1 stage

Status: local code fixes complete; SQL proposals PREPARED, NOT APPLIED. Docker-dependent execution is paused at the user's request. No shared Supabase writes, migrations, Storage setting changes, database resets, commits or pushes occurred.

## What changed now

- Profile/signup names are trimmed and validated as 1–100 characters for the legacy display name. First/last name changes enforce a 100-character combined name, including the separating space. Partial updates read the persisted other name before validation and write a consistent name pair. Unicode code points match PostgreSQL character counting.
- Empty/whitespace/explicit-null phone becomes SQL NULL; omitted phone stays unchanged. Nontext/null name/location fields, arrays/nonobject bodies and invalid phone values fail with 400 before any write. The profile model still allowlists editable fields and never accepts role/id/email/avatar_path from generic PATCH.
- UI layout/theme remains intact; profile edit gives a combined-name error before submitting an invalid form. Signup already had a 100-character HTML maximum; backend checks now agree.
- Deposits, withdrawals, debit/credit, trade settlement and reset remain disabled in the application. Preparing a SQL function is not enabling a production feature.

Owned application files: `backend/src/controllers/auth.controller.ts`, `backend/src/controllers/profile.controller.ts`, `backend/src/models/user.model.ts`, new `backend/src/models/profile-validation.ts`, `frontend/lib/profile-api.ts`, `frontend/app/profile/edit/page.tsx`. No shared config/module/main/request helper, dependencies, teammate files or palette tokens were changed in this stage.

## Files and approval decisions

| Proposal | What you approve | Reversal / conditions |
| --- | --- | --- |
| `00_preflight.sql` | Read-only metadata/data inspection; no mutation | Capture fresh owner/ACL/function definitions and inspect drift |
| `01_permissions.capture-rollback.sql` | Read-only generation of exact pre-change direct table/column grant restoration SQL | Download/save its single rollback_sql result BEFORE up; review it as SQL, never paste it into chat with unrelated secrets |
| `01_permissions.up.sql` | Revoke unnecessary PUBLIC/anon/authenticated rights on exactly profiles/wallets/wallet_transactions; retain authenticated profile SELECT | Existing own-profile policy remains; service-role app access remains. Fails rather than silently changing role memberships or using CASCADE when inherited rights remain |
| `01_permissions.verify.sql` | Read-only effective privilege matrix and policy/column checks | Expect no client write/TRUNCATE/REFERENCES/TRIGGER; profile SELECT only for authenticated, controlled by existing RLS |
| `02_avatar_policies.up.sql` | Six policies on storage.objects limited to profile-avatars; own UUID-v4 raster paths only; no client overwrite; cross-user/anonymous boundary survives broad permissive policies | Existing bucket must already be PRIVATE. No storage.buckets UPDATE, bucket recreation or unrelated policy deletion |
| `02_avatar_policies.down.sql` | Remove only the six newly named policies if rollback is approved | Does not make the bucket public; do not restore public exposure automatically |
| `02_avatar_policies.verify.sql` | Read-only bucket/policy/unsafe-TRUNCATE checks | Does not replace real Storage API isolation tests |
| `03_wallet_idempotency_and_signup.up.sql` | One atomic migration bundle: new keyed wallet_apply overload, disable unsafe legacy overload, missing initial-capital unique index, FUTURE signup capital 100,000 | Requires team confirmation of 100,000, passing disposable tests, current function owners postgres, matching existing index definitions and clean data preflight |
| `03_wallet_idempotency_and_signup.down.sql` | Restore the exported old function definitions/legacy execute privilege, remove only the new overload/index | No balance/history changes. Restores old non-idempotent helper and 1,000,000 future-signup policy; emergency/manual owner decision only |
| `03_wallet.verify.sql` | Read-only function ACL/index/duplicate/invariant/reconciliation checks | No test signup or monetary mutation on shared Supabase |

No file adds/recreates existing profile/reservation/reference/key columns or the already-valid wallet PK/reference/idempotency indexes. Only the missing initial-capital index is proposed.

## Exact manual sequence after review

1. **Do not apply the wallet SQL yet.** Disposable database mutation/concurrency tests have not run because Docker-dependent work was paused. First approve resuming those isolated tests (separately from approving any shared-database change), or have the team run them in a controlled disposable environment. Do not point the prepared test runner at Supabase.
2. Obtain team confirmation that FUTURE signup capital should be BDT 100,000. The reviewed current trigger is BDT 1,000,000. Neither the up nor down file modifies existing wallet balances or rewrites historical credits.
3. In Supabase SQL Editor, review/run ONLY the SELECT-only `00_preflight.sql`, the existing effective-access checks and the verify files first. Confirm owners/definitions match the export and no unknown production caller needs the legacy four-argument helper. Download original function definitions/ACLs; if anything drifted, revise proposals/rollback rather than overwriting it.
4. Run `01_permissions.capture-rollback.sql` READ ONLY and download its rollback_sql value as your private rollback file. It captures direct grants including PUBLIC and explicit column ACLs, preserving grantors/grant options. Confirm the operator can SET ROLE to the captured grantors. The up file uses no CASCADE or role-membership changes; inherited permissions cause rollback/failure requiring further review.
5. After explicit approval of permission hardening, manually execute `01_permissions.up.sql`, then its verify file. App model/profile reads/writes continue via the trusted backend; authenticated direct profile reads retain their existing own-row policy. The migration deliberately leaves service_role privileges and policies unchanged. It does not claim to protect against arbitrary misuse of a trusted service key.
6. After explicit approval of the Storage change, go to Supabase **Storage → profile-avatars → bucket settings** and switch the EXISTING bucket to **Private**. Keep the 2,097,152-byte limit and the exact JPEG/PNG/WebP MIME allowlist. Do not create a second bucket, move files, or change other buckets. Execute `02_avatar_policies.up.sql` only after the bucket is private; the preflight otherwise aborts. Verify metadata with its verify file.
7. With two distinct test-user JWTs in a disposable Supabase environment, verify own upload/list/read/delete, denial for the other user's folder, anonymous denial, denial of nested/arbitrary paths and SVG/oversize uploads, and denial of overwriting an existing avatar. Check unrelated bucket behavior remains unchanged. PostgreSQL fixture tests cover row policy behavior only, not the real Storage API, JWT validation or MIME enforcement. Signed URLs are bearer links valid for the configured short expiry; folder policies do not stop a user sharing their signed link.
8. Enable `PROFILE_AVATARS_ENABLED=true` on trusted NestJS only after Storage checks pass. No browser secret or service-key upload bypass is needed. Current code keeps uploads/display disabled for a public bucket.
9. Once database tests pass, and the team approves BOTH keyed wallet behavior and 100,000 future capital, schedule a brief signup/wallet-writer maintenance window. Manually apply `03_wallet_idempotency_and_signup.up.sql` AS ONE transaction/file. This avoids a committed state where the legacy helper is disabled but the old signup function still calls it. In-flight old signup transactions may need retry during deployment; stop new signups while applying. Lock/statement timeouts fail safely rather than waiting indefinitely. No auth schema/table or existing trigger is recreated.
10. Run `03_wallet.verify.sql`. Confirm old helper is unavailable to service_role, new helper is not executable by anon/authenticated, the missing initial index is valid, and old balances/history are unchanged. Do not create shared test accounts or move shared money as an unapproved verification step.
11. Keep application monetary controls disabled after SQL application. A later code stage must connect authenticated server routes to the reviewed RPC, preserve one key across retries, map errors correctly, and pass acceptance tests before enabling controls. Buy/sell require Nehal's all-in-one trade settlement; reset is deliberately rejected and requires a separate AAL2/holdings/orders design.

## New wallet_apply contract

The old signature returns a wallet composite. PostgreSQL cannot change its return type with CREATE OR REPLACE, so the proposal adds an explicit five-argument overload:

```text
wallet_apply(p_user_id uuid, p_amount numeric, p_type text,
             p_note text, p_idempotency_key text) -> jsonb
```

All five arguments are required (note may be NULL); no generated/default key exists. `p_amount` is a POSITIVE boundary amount, at most 999999999999.99 and exactly representable in cents. Withdrawal derives a negative ledger delta internally. Deposit derives positive delta. Initial capital is restricted to the signup trigger, deterministic per-user `signup-initial:v1` key, new zero wallet and 100,000 amount. Buy/sell/reset are rejected.

- NestJS must derive p_user_id from a verified session, never from the caller's body. The new function is service-role-only, not a user-facing generic credit RPC. Owner/provisioning SQL runs as trusted postgres.
- Strict finite/amount/type/key/note checks precede writes. The function locks the one wallet row, looks for the same user's key, compares signed amount/type/note (target is bound by user), and returns the old immutable entry on a valid retry BEFORE current-funds validation.
- New operations validate available/reserved/cash consistency, update cash and append the keyed ledger entry in the same PostgreSQL transaction. The existing partial index is reused as the uniqueness backstop. SQLSTATE 40001 at stricter isolation levels requires retrying with the original key.
- Replay returns only original ledger fields: entry ID/reference/user/type/signed amount/balance_after/note/key and a canonical UTC timestamp. No current available balance, replay flag or fresh timestamp is introduced. Currency is always simulated BDT. Additional response fields in a future API would need stable original storage/versioning.
- Historical NULL-key entries remain readable. The proposed initial index guards later duplicate initial entries even when their keys are NULL. Existing legacy accounts are not backfilled or recredited.
- Four-argument wallet_apply is replaced with an explicit unsupported-operation error and service execution revoked. This prevents an unkeyed bypass while retaining the old signature for a clear failure. The existing signup function is updated within the same transaction.

Existing table privileges still allow trusted service/owner maintenance to change records outside the helper; preserving immutable production ledger guarantees requires restricting normal writer paths and treating the service key as privileged. This proposal does not add a broad ledger DELETE-blocking trigger that would silently change the current auth-user cascade-delete behavior. Retention/maintenance policy remains a separate owner decision.

## Validation results

| Check | Status |
| --- | --- |
| Backend TypeScript build | PASS |
| `node --test tests/profile-wallet.test.cjs` | PASS: 25 non-destructive/mocked tests |
| Frontend lint and `tsc --noEmit --incremental false` | PASS |
| Frontend production build | PASS |
| Python fixture runner/parser syntax and plan-only mode | PASS; no Docker/DB calls |
| SQL execution, function runtime/rollback/concurrency tests | NOT RUN: user paused Docker-dependent operations |
| Real Supabase Storage API/JWT/MIME isolation tests | NOT RUN; requires owner-approved disposable Supabase test environment |

An initial new unit fixture did not model the persisted long first name needed to trigger the combined-name rejection. The fixture was corrected and all 25 tests now pass. No financial function/concurrency result is claimed from those mocked tests.

Prepared database test files: `backend/tests/database/fixture.sql`, `exported-functions.sql` and `wallet_disposable.py`. Plan-only command (safe now):

```text
python backend/tests/database/wallet_disposable.py --plan
```

After explicit approval to resume Docker-dependent work ONLY:

```text
python backend/tests/database/wallet_disposable.py --run-disposable
```

That opt-in runner creates one randomly named, labelled PostgreSQL 16 container with no network and no published port, no volume and no .env loading. It accepts no DSN/URL/existing container. It applies fixtures/proposals only there and removes only its own label-checked container at cleanup. It is NOT a local Supabase stack. It has NOT been run. Tests are prepared for permission rollback, own-profile/Storage RLS isolation, untouched legacy balances, initial uniqueness, original replay after later changes/exhausted cash/timezone changes, payload mismatch, independent/concurrent keys, withdrawal races, reserved funds, validation, induced ledger failure rollback and exact reconciliation.

The command that opened Docker Desktop earlier was `Start-Process -FilePath 'C:\Program Files\Docker\Docker\Docker Desktop.exe' -WindowStyle Hidden`. Docker opened its own window despite the hidden-launch option. No container was started; no Docker command was issued after the user requested the pause. This stage does not require Docker to use the completed profile code fixes.

## Reference documentation

[Supabase Storage access control](https://supabase.com/docs/guides/storage/security/access-control), [private bucket behavior](https://supabase.com/docs/guides/storage/buckets/fundamentals), [PostgreSQL function signatures/return types and security](https://www.postgresql.org/docs/current/sql-createfunction.html).
