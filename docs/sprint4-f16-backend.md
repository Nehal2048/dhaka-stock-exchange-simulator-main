# F16 leaderboard backend API

`GET /api/leaderboard?sort=returnPct&limit=50` requires a bearer token and current application account access. Successful responses use `Cache-Control: private, no-store`.

- `sort` is optional. Accepted values are `returnPct` (default), `totalPnl`, and `portfolioValue`.
- `limit` is an optional decimal integer from 1 through 200 (default 50). Invalid values and duplicated parameters return 400.
- Invalid or missing credentials return 401. Banned and actively timed-out callers receive 403 under the existing guard. Provider failures, invalid valuations and missing account profiles fail closed with 503 and a generic message.

| Response field | Contract |
| --- | --- |
| `sortedBy` | Requested category |
| `status` | `ready` or `unavailable` |
| `dataQuality` | `complete` for the verified source responses, or `realizedPnlTruncated` when a sell response omitted records |
| `entries` | Top entries after the global rank pass |
| `me` | The viewer's global entry, or null |
| `meStatus` | `ranked`, `ineligible`, or `unranked` when an otherwise eligible viewer cannot be ranked in the requested category |
| `updatedAt` | UTC ISO calculation completion time, including when the result is unavailable |

Entries contain numeric `rank`, string `name`, numeric or nullable `returnPct` and `totalPnl`, numeric `portfolioValue`, and boolean `isMe`. Return is `Portfolio.returnPct`, total P/L is the rounded sum of realized and unrealized P/L, and value is `Portfolio.totalEquity`. The portfolio model uses cost for legitimately missing quotes and returns zero percentage for a fully sold portfolio with no remaining cost. Values follow the existing two-decimal Portfolio precision. Descending ranks share places on exact ties, leaving gaps, such as 1, 1, 3. UUID order resolves display order within ties and stays server-side.

A ready empty result has no entries. An exact count attached to the same sell response detects truncation even when the hosted row cap is configured below 1,000. When truncation is detected anywhere in the candidate set, return and P/L sorts return HTTP 200 with `status: unavailable`, no entries, and a null viewer row. Equity still ranks all eligible candidates, with both affected metrics null on the impacted entries. A missing count or incomplete holdings/quote response fails the request. Do not treat null metrics as zero.

Candidates are regular users with at least one completed simulator trade, no permanent ban or active timeout, and neither confirmed imports nor a committed F15 import-cash key. Comment restrictions and expired timeouts do not affect eligibility. A genuine draft, cancelled or failed import is insufficient for exclusion unless applied cash evidence exists. Historical holdings-only partial writes without provenance remain unresolved.

Candidate reads use UUID keyset pages of up to 200, continuing to an empty page even under a lower provider cap. At most six Portfolio reads run at once. Each eligible candidate is calculated once per request. Results are recomputed without caching or market synchronization. For Step 12, re-request while the page is visible, preserve the current sort and limit, and render a distinct unavailable state. Portfolio and eligibility reads span several database statements. A trade, price, profile or import change during a request may be reflected at different times. The timestamp describes calculation completion and makes no source-freshness guarantee.

For deployment, verify the reviewed F17 account columns, required service-role grants/RLS, trade execution records, F15 status semantics and import ledger contract. Apply [01_candidates.sql](../backend/proposals/sprint4-f16/01_candidates.sql) through database-owner review before releasing the route. It introduces one service-only, security-invoker read function and uses no competition RPC or table. Review query plans and index coverage for profile UUID pagination and the trade, import, and wallet lookups before enabling at scale. To roll back, disable the route and revoke service execution on `public.f16_leaderboard_candidates(uuid,timestamptz,integer)`.
