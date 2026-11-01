"use client";

// Feature 6: Virtual Buy and Sell Trading
// Owner: Nehal · Sprint 1 · API calls: lib/trade-api.ts
//
// Buy/sell box shown on each company page (Jubair's company-details.tsx already renders it).
// Build the whole feature inside this component, so neither of you needs to edit the other's file.
import { ComingSoon } from "./coming-soon";

export function TradePanel({ symbol }: { symbol: string }) {
  return <ComingSoon feature={`Buy and sell ${symbol}`} owner="Nehal" />;
}
