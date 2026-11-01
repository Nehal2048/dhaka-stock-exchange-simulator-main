"use client";

// Feature 5: Individual Company Details and Stock Analysis
// Owner: Jubair · Sprint 1 · API calls: lib/company-details-api.ts
import { ComingSoon } from "../../components/coming-soon";
import { TradePanel } from "../../components/trade-panel";

export function CompanyDetails({ symbol }: { symbol: string }) {
  return (
    <div className="space-y-6">
      <h1 className="font-mono text-2xl font-semibold tracking-tight">
        {symbol}
      </h1>
      <ComingSoon
        feature="Prices, price chart and financial information"
        owner="Jubair"
      />
      {/* Buy/sell box. Built by Nehal (Feature 6) in app/components/trade-panel.tsx. */}
      <TradePanel symbol={symbol} />
    </div>
  );
}
