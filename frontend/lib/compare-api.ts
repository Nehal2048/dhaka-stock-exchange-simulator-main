// Feature 13: Stock Comparison and Financial Ratios · Owner: Jubair · Sprint 3
// Backend: backend/src/controllers/compare.controller.ts (UML Company ratios + DailyQuote)
import { request } from "./api";

export interface ComparedCompany {
  symbol: string;
  name: string;
  sector: string;
  category: string;
  ltp: number | null;
  changePct: number | null;
  periodReturnPct: number | null;
  avgVolume: number | null;
  eps: number;
  navPerShare: number;
  peRatio: number | null;
  pbRatio: number | null;
  dividendYield: number | null;
  marketCapMn: number | null;
  history: { date: string; close: number; volume: number }[];
}

export const compareApi = {
  // 2 to 4 symbols, e.g. compare(["GP", "BATBC"], 365)
  compare: (symbols: string[], days = 365) =>
    request<ComparedCompany[]>(
      `/compare?symbols=${encodeURIComponent(symbols.join(","))}&days=${days}`,
    ),
};
