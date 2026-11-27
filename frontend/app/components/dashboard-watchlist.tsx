'use client';

// Feature 12: Personal Watchlist (Dashboard Section) · Owner: Jubair
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getWatchlist, type WatchlistEntry } from '@/lib/watchlist-api';

const num2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function DashboardWatchlist() {
  const [items, setItems] = useState<WatchlistEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getWatchlist()
      .then(setItems)
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : 'Failed to load watchlist'),
      );
  }, []);

  return (
    <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-foreground">My Watchlist</h2>
        <Link href="/watchlist" className="text-sm text-link hover:underline">
          View all &rarr;
        </Link>
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}
      {!error && items === null && <p className="text-sm text-muted">Loading watchlist…</p>}
      {!error && items !== null && items.length === 0 && (
        <p className="text-sm text-muted">
          No stocks watched yet. Open any company in{' '}
          <Link href="/companies" className="text-link hover:underline">
            Companies
          </Link>{' '}
          to add one.
        </p>
      )}

      {items && items.length > 0 && (
        <ul className="divide-y divide-border">
          {items.slice(0, 6).map((item) => {
            const up = (item.change ?? 0) > 0;
            const down = (item.change ?? 0) < 0;
            const color = up ? 'text-success' : down ? 'text-danger' : 'text-muted';

            return (
              <li key={item.symbol} className="flex items-center justify-between py-2.5 text-sm">
                <div className="min-w-0">
                  <Link
                    href={`/companies/${item.symbol}`}
                    className="font-mono font-semibold text-link hover:underline"
                  >
                    {item.symbol}
                  </Link>
                  <p className="truncate text-xs text-muted">{item.name}</p>
                </div>
                <div className="text-right tabular-nums">
                  <p className="font-medium text-foreground">
                    {item.ltp !== null ? `BDT ${num2.format(item.ltp)}` : '—'}
                  </p>
                  {item.changePct !== null && (
                    <p className={`text-xs font-medium ${color}`}>
                      {up ? '+' : ''}
                      {num2.format(item.changePct)}%
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default DashboardWatchlist;