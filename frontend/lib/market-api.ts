// lib/market-api.ts · Feature 4 (Jubair)
import { request } from './api';

export interface MarketMover {
  symbol: string;
  name: string;
  ltp: number;
  ycp: number;
  change: number;
  changePct: number;
  volume: number;
}

export interface MarketOverview {
  sessionDate: string | null;
  dsex: number | null;
  ds30: number | null;
  dses: number | null;
  totalTurnover: number;
  totalVolume: number;
  totalTrades: number;
  advancing: number;
  declining: number;
  unchanged: number;
  topGainers: MarketMover[];
  topLosers: MarketMover[];
}

export function getMarketOverview(limit = 5): Promise<MarketOverview> {
  return request<MarketOverview>(`/market/overview?limit=${limit}`);
}