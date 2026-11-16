// Feature 4: Daily Market Overview · Owner: Jubair · Sprint 2
// Backend: backend/src/controllers/market.controller.ts
import { request } from "./api";

// UML DailyMarketSummary. Index values are null until uploaded for that day.
export interface DailyMarketSummary {
  sessionDate: string;
  dsex: number | null;
  ds30: number | null;
  dses: number | null;
  turnover: number;
  volume: number;
  transactions: number;
  advancing: number;
  declining: number;
  unchanged: number;
}

// UML DailyQuote (one day's prices) plus its company. Same shape as Quote in
// company-details-api.ts.
export interface CompanyQuote {
  symbol: string;
  name: string;
  date: string;
  ycp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  value: number;
  trades: number;
  change: number | null;
  changePct: number | null;
}

const query = (date?: string) => (date ? `&date=${date}` : "");

export const marketApi = {
  getSummary: (date?: string) =>
    request<DailyMarketSummary>(
      `/market/summary${date ? `?date=${date}` : ""}`,
    ),
  getGainers: (limit = 10, date?: string) =>
    request<CompanyQuote[]>(`/market/gainers?limit=${limit}${query(date)}`),
  getLosers: (limit = 10, date?: string) =>
    request<CompanyQuote[]>(`/market/losers?limit=${limit}${query(date)}`),
};
