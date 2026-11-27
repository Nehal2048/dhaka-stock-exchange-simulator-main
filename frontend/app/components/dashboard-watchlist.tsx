"use client";

// Feature 12: Personal Watchlist · Owner: Jubair · Sprint 2 · API calls: lib/watchlist-api.ts
// Shows: the first few watched stocks with latest price and change, with a link to /watchlist.
import { ComingSoon } from "./coming-soon";

export function DashboardWatchlist() {
  return (
    <section aria-labelledby="dashboard-watchlist-heading">
      <h2 id="dashboard-watchlist-heading" className="mb-3 text-lg font-semibold">
        My watchlist
      </h2>
      <ComingSoon feature="My watchlist" owner="Jubair" sprint={2} />
    </section>
  );
}
