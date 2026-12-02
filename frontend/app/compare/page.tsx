// Feature 13: Stock Comparison and Financial Ratios · Owner: Jubair · Sprint 3
// API calls: lib/compare-api.ts · Shows: 2 to 4 companies side by side, with a price
// performance chart, trading volume and ratios (P/E, P/B, dividend yield, market cap, EPS, NAV).
import type { Metadata } from "next";
import { ComingSoon } from "../components/coming-soon";
import { SiteHeader } from "../components/site-header";

export const metadata: Metadata = { title: "Compare · DSE Simulator" };

export default function ComparePage() {
  return (
    <div className="flex flex-1 flex-col bg-background">
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight">
          Compare companies
        </h1>
        <p className="mb-6 mt-1 text-sm text-muted">
          Up to four companies side by side: price performance, volume and
          financial ratios.
        </p>
        <ComingSoon feature="Stock comparison" owner="Jubair" sprint={3} />
      </main>
    </div>
  );
}
