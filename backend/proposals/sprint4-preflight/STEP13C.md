# Step 13C migration handoff

The database owner retains the recovery scripts and disposable tooling referenced here in the private operator package. Obtain those files from the owner before running recovery steps or the disposable acceptance harness.

The corrected fingerprint report matches six expected routines. Hosted query 11 passed. Query 12 reports zero incompatible wallets, an effective Auth lock ACL, and visible managed policy configuration. The project role neither inherits nor can switch to the Storage table owner.

## Approval gates

The production Dashboard confirms scheduled backups are unavailable on this Free project. The project member explicitly deferred the full manual database backup and accepted the associated recovery limitations for Step 13C. No full database backup, tested restore point, or PITR recovery point is claimed. The private configuration capture and scoped rollback scripts remain required. They cannot recover lost user records, wallet history, or Storage files. The manual backup procedure (private operator package) remains available.

- The project member confirmed that refreshed hosted queries 05, 11, 12 and 13 passed. Query 13 confirms the managed policy path for postgres. Use the authorized Dashboard SQL Editor for 07. If permission is refused, stop. Do not change a managed owner or role.
- Capture live routine definitions, triggers, policies, metadata, settings, and exact direct ACLs before any writes. Store the capture privately outside Git. Confirm Data API schema exposure and the approved way to record applied SQL files.
- Obtain explicit owner approval for the exact proposals, including the separate financial-input grant correction. Schedule a quiet window with signup, profile, wallet, trade, import and comment writes drained. Coordinate the market scheduler. Keep competition start and end away from busy financial writes, and confirm that the latest quote date is acceptable.

## Stage 0. Private capture only

Open the shared Dhaka Stock Exchange Simulator production project as the authorized postgres operator. Run the entire 00_owner_private_capture.sql file first. Expect result sets for the six checked routines, settings and wallet-related relation and column ACLs, signup and enforcement trigger metadata, role memberships and paths, policies and sequence grants. The transaction ends with ROLLBACK. Save all outputs privately. If the SQL Editor exports only the last grid, use the numbered standalone capture queries (private operator package) for missing result sets. Each file contains the unchanged SELECT and complete read-only wrapper. Match the saved CSV names to their SQL file stems and retain any prior export that covers the same catalog data. Do not consider a partial capture complete.

Next, save the separate read-only exports 02, 04, 07, 08 and 13 from the target project. They record owner and RLS metadata, current profile and Storage policies, seven-table ACL evidence, the settings singleton, and the managed policy path. Keep the prior 05, 11 and 12 outcomes with these. Report only completion or a sanitized error. Do not share raw routines or ACL capture files in chat.

Stop here. Stage 1 requires explicit confirmation that Stage 0 completed, the database owner approved the listed migrations and separate grant correction, and the quiet-write window is active. Submit each stage alone and report its checkpoint before starting the next. If any statement or checkpoint fails, stop and preserve the first SQLSTATE and error privately. If a migration committed but its checkpoint failed, keep the application disabled and inspect the committed state before any retry.

## Execution after approval

Run one complete SQL Editor file per submission. Stop after any failed transaction or checkpoint. Do not release the application until all applicable checkpoints pass.

| Order | Run | Expected result |
| --- | --- | --- |
| Capture | 00_owner_private_capture.sql (private operator package), plus read-only exports 02, 04, 07, 08, and 13 | Privately retained baseline and exact Storage policy grant |
| 1 | [00a_financial_input_grants.sql](sql-editor/00a_financial_input_grants.sql) then [00b_verify_financial_input_grants.sql](sql-editor/00b_verify_financial_input_grants.sql) | No effective client TRUNCATE or TRIGGER on the seven tables. Service-role CRUD remains. |
| 2 | [01_f17_base.sql](sql-editor/01_f17_base.sql) then [02_verify_f17_base.sql](sql-editor/02_verify_f17_base.sql) | Signup and restriction triggers, settings singleton, private audit and expected wallet/ledger permissions |
| 3 | [03_f17_admin_backend.sql](sql-editor/03_f17_admin_backend.sql) then [03a_verify_avatar_policy.sql](sql-editor/03a_verify_avatar_policy.sql) and [04a_verify_f17_admin.sql](sql-editor/04a_verify_f17_admin.sql) | Old policies compare unchanged. Two additional restrictive policies. Avatar policy is ALL for authenticated with matching USING/WITH CHECK guards for profile-avatars. The six-argument admin users RPC and admin reads are service-only. |
| 4 | [04_f17_admin_dashboard.sql](sql-editor/04_f17_admin_dashboard.sql) then [04a_verify_f17_admin.sql](sql-editor/04a_verify_f17_admin.sql) | Seven-argument users RPC, audit and timeout removal are service-only. Old users overload is absent. |
| 5 | [05_competitions.sql](sql-editor/05_competitions.sql) then [06_verify_competitions.sql](sql-editor/06_verify_competitions.sql) | Private competitions and snapshots, enabled freeze triggers and service-only RPCs |
| 6 | [07_f16_candidates.sql](sql-editor/07_f16_candidates.sql) then [08_verify_f16.sql](sql-editor/08_verify_f16.sql) | Candidate RPC uses SECURITY INVOKER and service-only execution. Underlying service column reads pass. |

The permission correction removes only client TRUNCATE and TRIGGER on the seven named public tables. Repository callers use ordinary CRUD, upsert, or purpose-built RPCs. Existing row policies, service grants, sequences and other client privileges stay in place. The migration checks the captured owner-issued direct grant shape and fails if inherited or PUBLIC routes retain either effective privilege. Revisit any external client requirements with the owner before approval.

## Failure and rollback

If 07 fails, its transaction rolls back its policy and RPC changes together. Leave existing policies in place and keep the new application disabled. Record each previously committed phase. Do not rerun committed fresh-install scripts. For an authorized policy smoke test use a disposable/staging project to verify own-avatar access, restrictions for existing sessions, unchanged rules on other buckets, and timeout expiry.

Disable and drain affected routes before rollback. Use 89_disable_f16.sql and 90_disable_competitions.sql to withdraw RPC access while retaining records. Keep F17 restrictions and audit in place. There is no approved full 07/08 rollback after use. Any later change to the avatar policy requires an approved replacement that preserves enforcement. For a wallet-only rollback use 91_f17_wallet_rollback.sql followed by 92_verify_f17_wallet_rollback.sql. Keep the input grant correction unless an owner explicitly requires restoration. File 88_restore_financial_input_grants.sql restores the captured direct privilege shape and reopens the original exposure.

Local PostgreSQL 17 disposable validation passed the full listed migration order, verified the original profile/Storage policies and remaining ACLs, restored the exact baseline ACL locally, and rejected a synthetic residual PUBLIC grant. The embedded fixture does not exercise Supabase's managed policy extension.
