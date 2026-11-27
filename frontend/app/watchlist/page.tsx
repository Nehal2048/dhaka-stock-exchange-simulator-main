// Feature 12: Personal Watchlist · Owner: Jubair · Sprint 2 · API calls: lib/watchlist-api.ts
// Shows: saved companies with latest price and change. The star button that adds a company
// lives on each company page (app/components/watchlist-button.tsx).
import type { Metadata } from "next";
import { ComingSoon } from "../components/coming-soon";
import { SiteHeader } from "../components/site-header";

export const metadata: Metadata = { title: "Watchlist · DSE Simulator" };

export default function WatchlistPage() {
  return (
    <div className="flex flex-1 flex-col bg-background">
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight">Watchlist</h1>
        <p className="mb-6 mt-1 text-sm text-muted">
          Companies you&apos;re keeping an eye on, with their latest prices.
        </p>
        <ComingSoon feature="Personal watchlist" owner="Jubair" sprint={2} />
      </main>
    </div>
  );
}
