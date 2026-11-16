"use client";

// Feature 4: Daily Market Overview · Owner: Jubair · Sprint 2 · API calls: lib/market-api.ts
// Shows: DSEX/DS30/DSES, turnover, volume, transactions, advancing/declining/unchanged, top gainers & losers.
import { ComingSoon } from "./coming-soon";

export function DashboardMarketOverview() {
  return (
    <section aria-labelledby="dashboard-market-overview-heading">
      <h2 id="dashboard-market-overview-heading" className="mb-3 text-lg font-semibold">
        Market overview
      </h2>
      <ComingSoon feature="Market overview" owner="Jubair" sprint={2} />
    </section>
  );
}
