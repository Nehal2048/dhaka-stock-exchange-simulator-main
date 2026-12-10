// lib/account-summary-api.ts · Feature 11 (Jubair)
// Backend: backend/src/controllers/account-summary.controller.ts
import { portfolioRequest } from './portfolio-api';

export interface SummaryHoldingRow {
  symbol: string;
  name: string;
  quantity: number;
  marketValue: number;
  totalCost: number;
  unrealizedPnl: number;
  marginable: boolean;
  weightPct: number;
}

export interface AccountSummary {
  ledgerBalance: number;
  availableBalance: number;
  purchasePower: number;
  totalEquity: number;
  marginableEquity: number;
  nonMarginableMarketValue: number;
  marginableMarketValue: number;
  totalMarketValue: number;
  totalCost: number;
  debt: number;
  debtRatio: number;
  unrealizedPnl: number;
  realizedPnl: number;
  returnPct: number;
  holdingsCount: number;
  marginableCount: number;
  nonMarginableCount: number;
  holdings: SummaryHoldingRow[];
}

// Match the exact route in account-summary.controller.ts
export function getAccountSummary(): Promise<AccountSummary> {
  return portfolioRequest<AccountSummary>('/portfolio/summary');
}