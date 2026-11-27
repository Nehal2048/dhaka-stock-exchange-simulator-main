// Feature 12: Personal Watchlist · Owner: Jubair · Sprint 2
// Backend: backend/src/controllers/watchlist.controller.ts (UML WatchListItem)
import { request } from "./api";

export interface WatchListItem {
  symbol: string;
  name: string;
  addedAt: string;
  lastPrice: number | null;
  change: number | null;
  changePct: number | null;
}

const path = (symbol: string) => `/watchlist/${encodeURIComponent(symbol)}`;

export const watchlistApi = {
  getAll: () => request<WatchListItem[]>("/watchlist"),
  isSaved: (symbol: string) => request<{ saved: boolean }>(path(symbol)),
  add: (symbol: string) => request<void>(path(symbol), undefined, "PUT"),
  remove: (symbol: string) => request<void>(path(symbol), undefined, "DELETE"),
};
