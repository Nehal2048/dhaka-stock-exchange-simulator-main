# Sprint 4 manual demonstration checklist

Open http://localhost:3000/login. Use an existing regular account and an existing administrator with a previously enrolled authenticator. Keep private names, emails, reasons, and identifiers out of screenshots or shared notes. Use two separate browser profiles so an administrator session cannot carry into the trader view.

## Hosted read-only walkthrough

### F16 leaderboard

- Open Leaderboard as a regular trader. The default category is Portfolio Return %. Switch to Total Profit / Loss and Portfolio Value. Each selection should load the matching server ranking and show a calculation timestamp.
- Look for the podium and table in a populated category. Check shared ranks only if current data contains a tie. Check that the table displays BDT, distinguishes gains and losses, and highlights the signed-in trader. Compare your portfolio value and financial fields against your own Portfolio page where available. The calculation times can differ.
- Check the personal rank panel. An eligible trader outside the top 50 should still see their global place. A trader with no completed trade, an applied import, or an administrator should not appear as eligible. Check against existing accounts only. Skip cases for which the hosted data has no natural example.
- Use Refresh rankings, and watch the timestamp after a minute in the visible tab. Test a narrow viewport. If the backend detects incomplete lifetime realized P/L, return and total P/L should show the unavailable state and offer Portfolio Value. A missing value displays a dash.

### F17 administrator

- As a regular user, open /admin and confirm the page denies administrator access. As the administrator, confirm an unverified session is asked for MFA if that state is available. Complete the normal authenticator flow and open Overview.
- Check user and restriction counts, the current capital display and the last successful market sync. Leave manual sync controls untouched.
- In Users, test search, filters and pagination where the existing data supports them. Open an existing user detail and close it without submitting a moderation action.
- Open Starting capital and confirm the current value is displayed. Open Audit history and inspect an existing event or the empty state. Leave settings and account state unchanged.
- If existing test accounts already have restrictions, verify the expected account access behavior. Do not change real accounts to create a demonstration case.

### Trading competitions

- As the administrator, open Admin dashboard → Competitions and inspect existing competitions and status filters. Open a competition to review scheduled and actual times, participation, and any available live or frozen standings.
- As a regular user, open Competitions from the main navigation. Confirm the list and details are readable and that the relevant join, withdrawal, or closed-registration state is shown. Leave registration and competition records unchanged.
- An empty hosted competition list is valid. Use the fixture walkthrough below if hosted data has no applicable competition states.

### Sprint 1–3 regression smoke test

- As a regular user, open Dashboard, Companies, Portfolio, P/L, Wallet and Ledger. Use existing records to confirm views load. Complete existing wallet MFA if prompted. Keep trades, deposits, withdrawals, imports and profile changes untouched.

## Mutating demonstration scenarios in disposable fixtures only

- F17. Demonstrate ban and restore, a temporary timeout and expiry, a comment-only restriction, and starting-capital changes for future synthetic signups. Check that audit entries appear and that the simulated accounts retain wallet and ledger history.
- Competitions. Create a synthetic competition, join and withdraw, capture start equity, exercise cash-flow-adjusted return and shared ranks, and finalize. Confirm frozen standings survive a later quote change. Demonstrate cancellation in a separate synthetic competition.
- F16. Use fixtures for leaderboard populations above 50, ties, excluded imports, and capped sell histories when hosted data has no suitable natural example.

Record the route, account role, expected outcome and actual outcome. Use sanitized HTTP status codes or short error descriptions. Existing deferrals cover lifetime P/L completeness, holdings-only historical import provenance, F11 authorization, unrelated lint, and the absent full database backup.
