// Feature 19: Mutual Funds and ETFs Information Directory · Owner: Tahmid · Sprint 4
// Backend: backend/src/controllers/funds.controller.ts (UML Fund, FundNav)
import { request } from "./api";

export type FundType = "mutual_fund" | "etf";

export interface Fund {
  symbol: string;
  name: string;
  type: FundType;
  manager: string | null;
  nav: number | null;
  marketPrice: number | null;
  discountPct: number | null; // negative = trades below NAV
  expenseRatio: number | null;
}

export interface FundNav {
  date: string;
  nav: number;
}

export interface FundDetails extends Fund {
  history: FundNav[];
  returnPct: number | null;
}

export const fundsApi = {
  getAll: (type?: FundType, q?: string) => {
    const params = new URLSearchParams();
    if (type) params.set("type", type);
    if (q) params.set("q", q);
    const query = params.toString();
    return request<Fund[]>(`/funds${query ? `?${query}` : ""}`);
  },
  getOne: (symbol: string, days = 365) =>
    request<FundDetails>(`/funds/${encodeURIComponent(symbol)}?days=${days}`),
};
