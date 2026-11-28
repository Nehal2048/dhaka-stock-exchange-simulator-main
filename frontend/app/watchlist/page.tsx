'use client';

// Feature 12: Personal Watchlist Page · Owner: Jubair
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ApiError, token } from '@/lib/api';
import {
  getWatchlist,
  removeFromWatchlist,
  type WatchlistEntry,
} from '@/lib/watchlist-api';

const num2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const whole = new Intl.NumberFormat('en-IN');

export default function WatchlistPage() {
  const router = useRouter();
  const [items, setItems] = useState<WatchlistEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  useEffect(() => {
    if (!token.get()) {
      router.replace('/login');
      return;
    }
    getWatchlist()
      .then(setItems)
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401) {
          token.clear();
          router.replace('/login');
          return;
        }
        setError(err instanceof Error ? err.message : 'Could not load watchlist');
      });
  }, [router]);

  const handleRemove = async (symbol: string) => {
    setRemoving(symbol);
    try {
      await removeFromWatchlist(symbol);
      setItems((prev) => (prev ? prev.filter((i) => i.symbol !== symbol) : prev));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : `Could not remove ${symbol}`);
    } finally {
      setRemoving(null);
    }
  };

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Personal Watchlist</h1>
          <p className="text-sm text-muted">
            Track your favorite DSE stocks and their latest price movements.
          </p>
        </div>
        <Link
          href="/companies"
          className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
        >
          Browse Companies
        </Link>
      </div>

      {error && (
        <div className="rounded-lg border border-danger-border bg-danger-bg p-4 text-sm text-danger">
          {error}
        </div>
      )}

      {items === null && !error && <p className="text-sm text-muted">Loading watchlist…</p>}

      {items !== null && items.length === 0 && (
        <div className="rounded-xl border border-border bg-surface p-8 text-center">
          <p className="text-foreground font-medium">Your watchlist is empty.</p>
          <p className="mt-1 text-sm text-muted">
            Visit any company page and click &ldquo;Add to Watchlist&rdquo; to track it here.
          </p>
        </div>
      )}

      {items !== null && items.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-surface-muted text-xs text-muted">
              <tr>
                <th className="px-4 py-3">Company</th>
                <th className="px-4 py-3">Sector</th>
                <th className="px-4 py-3 text-right">LTP</th>
                <th className="px-4 py-3 text-right">Change</th>
                <th className="px-4 py-3 text-right">Volume</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((item) => {
                const up = (item.change ?? 0) > 0;
                const down = (item.change ?? 0) < 0;
                const color = up ? 'text-success' : down ? 'text-danger' : 'text-muted';

                return (
                  <tr key={item.symbol} className="hover:bg-surface-muted">
                    <td className="px-4 py-3">
                      <Link
                        href={`/companies/${item.symbol}`}
                        className="font-mono font-semibold text-link hover:underline"
                      >
                        {item.symbol}
                      </Link>
                      <p className="text-xs text-muted">{item.name}</p>
                    </td>
                    <td className="px-4 py-3 text-muted">{item.sector}</td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums text-foreground">
                      {item.ltp !== null ? `BDT ${num2.format(item.ltp)}` : '—'}
                    </td>
                    <td className={`px-4 py-3 text-right font-medium tabular-nums ${color}`}>
                      {item.change !== null && item.changePct !== null
                        ? `${up ? '+' : ''}${num2.format(item.change)} (${up ? '+' : ''}${num2.format(item.changePct)}%)`
                        : '—'}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-muted">
                      {item.volume !== null ? whole.format(item.volume) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={removing === item.symbol}
                        onClick={() => handleRemove(item.symbol)}
                        className="rounded-md border border-border-strong px-2.5 py-1 text-xs text-danger hover:bg-danger-bg disabled:opacity-50"
                      >
                        {removing === item.symbol ? 'Removing…' : 'Remove'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}