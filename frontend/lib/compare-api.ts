// lib/compare-api.ts · Feature 13 (Jubair)
// Backend: backend/src/controllers/compare.controller.ts
import { request } from './api';
import type { PriceHistory } from './company-details-api';

export interface ComparedCompany {
  symbol: string;
  name: string;
  sector: string;
  category: string;
  marginable: boolean;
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
  pbRatio: number | null;
  navPerShare: number;
  faceValue: number;
  marketCapMn: number | null;
  paidUpCapitalMn: number;
  sharesOutstandingMn: number;
  lastDividendPct: number;
  dividendYieldPct: number | null;
  periodReturnPct: number | null;
  avgDailyVolume: number | null;
  history: PriceHistory[];
}

export interface ComparisonResult {
  days: number;
  companies: ComparedCompany[];
}

export interface CompanyOption {
  symbol: string;
  name: string;
  sector: string;
}

export function compareCompanies(
  symbols: string[],
  days = 365,
): Promise<ComparisonResult> {
  const query = encodeURIComponent(symbols.join(','));
  return request<ComparisonResult>(`/compare?symbols=${query}&days=${days}`);
}

// Reads Tahmid's GET /api/companies directory to populate the stock picker.
export async function getSelectableCompanies(): Promise<CompanyOption[]> {
  const res = await request<CompanyOption[] | { companies: CompanyOption[] }>(
    '/companies',
  );
  return Array.isArray(res) ? res : (res.companies ?? []);
}