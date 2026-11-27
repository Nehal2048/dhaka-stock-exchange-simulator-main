// lib/company-details-api.ts · Feature 5 (Jubair)
// Backend: backend/src/controllers/company-details.controller.ts
import { request } from './api';

// Fields that can be missing are null (no price data yet, or profile info not filled in).
export interface CompanyFinancials {
  symbol: string;
  name: string;
  sector: string;
  category: string;
  marginable: boolean;
  listingYear: number | null;
  isin: string | null;
  scripCode: string | null;
  instrument: string | null;
  headquarters: string | null;
  sessionDate: string | null;
  ltp: number | null;
  open: number | null;
  close: number | null;
  ycp: number | null;
  high: number | null;
  low: number | null;
  volume: number | null;
  value: number | null;
  trades: number | null;
  change: number | null;
  changePct: number | null;
  week52High: number | null;
  week52Low: number | null;
  eps: number;
  peRatio: number | null;
  navPerShare: number;
  faceValue: number;
  sharesOutstandingMn: number;
  paidUpCapitalMn: number;
  marketCapMn: number | null;
  lastDividendPct: number;
}

// One trading day.
export interface PriceHistory {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  trades: number;
}

// `request` adds the login token, which only exists in the browser,
// so call these from client components.
export function getCompanyDetails(symbol: string): Promise<CompanyFinancials> {
  return request<CompanyFinancials>(`/companies/${encodeURIComponent(symbol)}`);
}

export function getCompanyHistory(symbol: string, days: number = 365): Promise<PriceHistory[]> {
  return request<PriceHistory[]>(
    `/companies/${encodeURIComponent(symbol)}/history?days=${days}`,
  );
}
