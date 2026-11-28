// lib/watchlist-api.ts · Feature 12 (Jubair)
import { request } from './api';

export interface WatchlistEntry {
  symbol: string;
  name: string;
  sector: string;
  category: 'A' | 'B' | 'N' | 'Z' | null;
  marginable: boolean | null;
  listingYear: number | null;
  faceValue: number | null;
  sharesOutstandingMn: number | null;
  eps: number | null;
  navPerShare: number | null;
  lastDividendPct: number | null;
  addedAt: string;
  ltp: number | null;
  change: number | null;
  changePct: number | null;
  volume: number | null;
  sessionDate: string | null;
}

export function getWatchlist(): Promise<WatchlistEntry[]> {
  return request<WatchlistEntry[]>('/watchlist');
}

export function getWatchlistStatus(symbol: string): Promise<{ watched: boolean }> {
  return request<{ watched: boolean }>(`/watchlist/${encodeURIComponent(symbol)}`);
}

export function addToWatchlist(symbol: string): Promise<{ symbol: string; watched: true }> {
  return request<{ symbol: string; watched: true }>(
    `/watchlist/${encodeURIComponent(symbol)}`,
    { method: 'POST' },
  );
}

export function removeFromWatchlist(symbol: string): Promise<{ symbol: string; watched: false }> {
  return request<{ symbol: string; watched: false }>(
    `/watchlist/${encodeURIComponent(symbol)}`,
    { method: 'DELETE' },
  );
}