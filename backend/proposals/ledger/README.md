# Ledger SQL proposals — owner review required

No shared deployment has been performed. These files add a read path only.

## Preflight

Confirm target project and a backup/recovery plan. Compare live columns with the approved schema.
Confirm the three existing non-null key/reference unique indexes are valid/ready.
Record current execute_trade and wallet_apply definitions and privileges and verify they remain unchanged afterward.
Check no ledger_read_page overload or proposed index names already exist. The up script uses CREATE FUNCTION, not CREATE OR REPLACE, so an unexpected existing signature fails instead of being overwritten.
Confirm service_role has schema USAGE and table SELECT on trades/wallet_transactions. The migration does not grant table privileges or alter RLS.
Review inherited roles, function default privileges and effective grants; invoker security alone is not owner isolation.

## Deployment order (only after approval)

1. In Supabase SQL Editor, select and run EACH CREATE INDEX CONCURRENTLY statement in 02_ledger_indexes.up.sql separately. Do not wrap it in BEGIN/COMMIT, run both as one multi-statement query, or use a migration runner that wraps it. Check indisvalid/indisready after each; stop and inspect any failed concurrent index, do not blindly rerun.
2. Run 01_ledger_read_page.up.sql as a database owner. Its explicit transaction creates the function, revokes PUBLIC/anon/authenticated execution and grants only service_role execution atomically. No existing settlement function or grant is changed.
3. Run 03_ledger.verify.sql. Expected: prosecdef=false, provolatile=s (STABLE), fixed empty search_path and UTC timezone; anon/authenticated/PUBLIC effective execute=false; service_role=true; both new indexes valid/ready; service schema usage/table SELECT=true. Review role inheritance and RLS output. Stop on unexpected results; do not disable RLS or grant broad access to make a check pass.
4. Privately configure backend LEDGER_CURSOR_SECRET (at least 32 high-entropy bytes), restart/deploy the reviewed backend and frontend together.
5. Perform authenticated read-only acceptance using the checklist in docs/toha-feature9-ledger.md. Confirm historical verified pairs reported by the owner. Do not call execute_trade or wallet_apply to test this deployment.
6. Measure actual page-query plans in an approved staging/disposable environment with representative data. The symbol index remains deferred; add it only through a separate measured proposal.

Two chronological indexes retain all existing indexes. Source matching uses the existing owner/key unique indexes. There is no new ledger table or correlation column.
No production/shared SQL is run by automated tests or application startup.

## Security

The function is SECURITY INVOKER and has explicit backend service-role execution. An exposed service-role credential would still be privileged: guards, req.user.id and owner predicates are mandatory on every query.
The endpoint accepts no client owner argument. The backend signs cursors with owner/filter/bounds/expiry binding.
Function parameters are typed and query values parameterized; no dynamic SQL exists.
The RPC contains only SELECT-based financial reads, not cash/holdings/trade mutations.
Do not assume SQL-editor execution as postgres proves application/RLS security.

## Verification and rollback

03_ledger.verify.sql is read-only. Manually compare existing settlement definitions and effective permissions with preflight.
04_ledger.rollback.sql removes only new ledger objects. First roll back/stop the new application route; then run EACH statement separately outside a transaction. It uses no CASCADE and deletes no financial rows. If deployment was partial, run only statements for objects confirmed created by this proposal.
The disposable PostgreSQL suite runs the actual function script, privilege checks, read-only transaction, keyset walk and rollback statements. It creates chronological indexes normally in the fixture, so production concurrent-index BUILD behavior and hosted RLS must still be verified in staging.
