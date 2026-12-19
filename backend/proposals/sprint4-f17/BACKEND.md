# F17 backend integration

The database owner retains the recovery scripts and disposable tooling referenced here in the private operator package. Obtain those files from the owner before running recovery steps or the disposable acceptance harness.

Apply the database-owner-reviewed 03 migration and then 07_admin_backend.up.sql before deploying the backend that requires suspension columns. The follow-on adds read-only, service-only F17 queries and restrictive policies on authenticated direct profile reads and the private profile avatar bucket. It uses the existing write RPCs and does not alter signup allocation or financial history. The policy helper has no caller-supplied identity and reads fresh state through auth.uid(). Existing avatar ownership and immutability policies continue to apply. Other buckets are outside this restriction. Verify the actual profile and Storage owner/RLS configuration and the Auth schema reads before deployment. For SQL Editor execution, expand the access_contract.sql include and strip the psql ON_ERROR_STOP directive, then verify the flattened transaction in the fixture. The disposable fixture does not emulate Supabase Auth, Storage HTTP or PostgREST.

All F17 routes require AuthGuard followed by RolesGuard with the verified aal2 claim. Read routines also revalidate database role and current access. Client-supplied identity fields cannot select the actor. The AuthGuard re-reads account state even for an existing token. Login and refresh issue tokens only after this check. A missing or unreadable profile fails closed with 503. Invalid credentials produce 401 and bans or active timeouts produce 403. Comment-only restriction does not affect application access. The wallet and trade SQL triggers protect new financial transactions that race a ban.

Registration and recovery email stay public. Password recovery requires a verified identity, ownership of the session and the existing MFA checks; it can update the password for a restricted account without returning tokens or reopening access. The logout route can revoke a valid supplied session even if the profile is restricted or unavailable. It never accepts a user ID. Other session-based security and avatar operations use the normal account check.

Protected backend avatar operations check account state. The direct profile/avatar policies in 07 must be deployed and tested before treating those direct routes as enforced. Previously issued signed URLs can remain usable until their expiry, including the existing 300-second avatar display URL. F15 confirmation still needs its own atomic transaction and subsequent backend release checks.

## Admin API

All paths are under /api/admin and successful responses are private, no-store.

| Operation | Request and result |
| --- | --- |
| GET /overview | Exact profile and trade counts, exact total cash as a decimal string, and last successful F7 sync or null. Active excludes bans and current timeouts. Today and Monday-start week use Asia/Dhaka boundaries. |
| GET /users | Literal case-insensitive q search over profile name and Auth email, default limit 25 and cap 100. The response is {items,nextCursor}. The cursor preserves database timestamp precision and is scoped to the search. Rows expose ID, name, email, role, effective account status, timeout, comment restriction, registration date, last sign-in and decimal wallet cash, with nullable fields where unavailable. |
| PATCH /users/:id | The suspended compatibility boolean, plus reason and optional requestId. The database actions are ban and unban. Returns the updated user row. |
| POST /users/:id/moderation | Exact action ban, unban, timeout, restore_account, restrict_comments, restore_comments or remove_timeout. Reason is required. Only timeout accepts and requires a future expiresAt in UTC. Optional requestId identifies the audit event. Returns the updated user row. |
| GET /settings | {configurable,startingCapital}. The retained settings amount is hidden when the database update grant is disabled, including wallet rollback. |
| PUT /settings | startingCapital is a JSON number in BDT between 1,000 and 100,000,000 with up to two decimals. Optional reason and requestId. Returns current settings. A disabled allocator rejects an edit. |

The write model calls f17_moderate or f17_set_starting_capital directly. SQL atomically revalidates the actor, changes the target and appends the audit record. Request IDs are unique per actor. A duplicate returns a conflict, and a write can be committed even if the following response read fails. Re-read the account or settings before retrying an ambiguous response with a new request ID. Routine errors map to generic 400, 403, 404, 409 or 503 responses.

Run the PostgreSQL acceptance harness and the NestJS test suite before deployment. During allocator rollback, disable writes on the application side and drain in-flight requests before invoking 05. The companion settings query observes the same service-role grant used by the guarded write and returns a disabled state without showing the retained amount. Keep the direct restriction policies in place during wallet rollback.

## Dashboard completion extension

Apply 08_admin_dashboard.up.sql after 07_admin_backend.up.sql. This separately reviewed transaction updates the user RPC with a status filter and adds f17_admin_audit and f17_remove_timeout. For SQL Editor execution remove the psql ON_ERROR_STOP directive and submit the transaction intact.

GET /users accepts status active, banned, or timedOut. GET /users/:id returns one account. GET /audit returns {items,nextCursor} in descending event ID order and uses a decimal-string cursor. GET /overview includes effective settings and five recent audit events. Permanent bans take priority over timeouts for account counts. Comment restrictions are an independent, overlapping count. The moderation endpoint accepts remove_timeout, which checks the target under the existing SQL lock and audits the existing restore_account action. The PATCH compatibility route accepts suspended only. No HTTP role-changing operation is exposed.
