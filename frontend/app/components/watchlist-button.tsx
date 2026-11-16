"use client";

// Feature 12: Personal Watchlist · Owner: Jubair · Sprint 2 · API calls: lib/watchlist-api.ts
// "Add to watchlist" star on each company page (already placed in company-details.tsx).
// Build the feature inside this component so the company page file doesn't need editing.
export function WatchlistButton({ symbol }: { symbol: string }) {
  return (
    <button
      type="button"
      disabled
      title={`Watchlist coming in Sprint 2 (${symbol})`}
      className="rounded-lg border border-border-strong px-3 py-1.5 text-sm text-muted disabled:cursor-not-allowed disabled:opacity-60 print:hidden"
    >
      ☆ Watch
    </button>
  );
}
