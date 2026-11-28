'use client';

// Feature 12: Personal Watchlist · Owner: Jubair
import { useEffect, useState } from 'react';
import {
  addToWatchlist,
  getWatchlistStatus,
  removeFromWatchlist,
} from '@/lib/watchlist-api';

export function WatchlistButton({ symbol }: { symbol: string }) {
  const [watched, setWatched] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setLoading(true);
    getWatchlistStatus(symbol)
      .then((res) => setWatched(res.watched))
      .catch(() => setWatched(false))
      .finally(() => setLoading(false));
  }, [symbol]);

  const handleToggle = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (watched) {
        await removeFromWatchlist(symbol);
        setWatched(false);
      } else {
        await addToWatchlist(symbol);
        setWatched(true);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      disabled={loading || busy}
      onClick={handleToggle}
      className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition disabled:opacity-50 print:hidden ${
        watched
          ? 'border-success-border bg-success-bg text-success hover:opacity-90'
          : 'border-border-strong bg-surface text-foreground hover:bg-surface-muted'
      }`}
    >
      {loading ? '…' : watched ? '★ Watching' : '☆ Add to Watchlist'}
    </button>
  );
}

export default WatchlistButton;