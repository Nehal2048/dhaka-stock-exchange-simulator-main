// Feature 8: Portfolio and Holdings Management · Owner: Nehal · Sprint 2
// Backend: backend/src/controllers/portfolio.controller.ts (UML Portfolio, Holding)
import { ApiError } from "./api";
import { profileRequest } from "./profile-api";

export interface Holding {
  symbol: string;
  name: string | null;
  quantity: number;
  saleableQuantity: number;
  averageCost: number;
  lastPrice: number | null;
  marginable: boolean;
  totalCost: number;
  marketValue: number | null;
  unrealizedPnl: number | null;
}

export interface Portfolio {
  holdings: Holding[];
  totalCost: number;
  marketValue: number;
  realizedPnl: number;
  unrealizedPnl: number;
  totalEquity: number;
  marginableEquity: number;
  returnPct: number;
  cashBalance: number; // wallet ledger balance included in totalEquity
}

// Portfolio data uses the wallet's MFA check, so it raises the same step-up event.
// Also used by Feature 11 (lib/account-summary-api.ts), which shares the MFA check.
export async function portfolioRequest<T>(path: string): Promise<T> {
  try {
    return await profileRequest<T>(path);
  } catch (error) {
    if (
      error instanceof ApiError &&
      error.status === 403 &&
      error.message.startsWith("WALLET_MFA_REQUIRED") &&
      typeof window !== "undefined"
    )
      window.dispatchEvent(new Event("dse:wallet-step-up-required"));
    throw error;
  }
}

// Feature 10: Portfolio Profit and Loss Analysis · Owner: Nehal · Sprint 3
// Backend: backend/src/controllers/pnl.controller.ts
export interface CompanyPnl {
  symbol: string;
  name: string | null;
  quantity: number; // still held (0 = sold completely)
  invested: number; // everything bought, incl. commission
  totalCost: number; // cost of the shares still held
  marketValue: number | null;
  realizedPnl: number;
  unrealizedPnl: number | null;
  unrealizedPct: number | null; // unrealized ÷ cost held
  totalPnl: number;
  pnlPct: number | null; // total P/L ÷ invested
}

export interface PnlPoint {
  date: string;
  totalCost: number; // cost of the shares held that day
  marketValue: number;
  realizedPnl: number; // running total
  unrealizedPnl: number;
  invested: number; // everything bought up to that day, incl. commission
}

// One company's own history, for comparing companies on the chart.
export interface PnlSeries {
  symbol: string;
  points: PnlPoint[];
}

export interface PnlReport {
  totalCost: number;
  marketValue: number;
  realizedPnl: number;
  unrealizedPnl: number;
  totalPnl: number;
  pnlPct: number; // total P/L ÷ cost of shares held (Portfolio returnPct)
  unrealizedPct: number;
  realizedPct: number | null; // realized ÷ cost of shares sold
  invested: number;
  commission: number;
  days: number;
  byCompany: CompanyPnl[]; // biggest total P/L first
  historyOf: string[]; // companies the history covers (empty = all)
  history: PnlPoint[]; // oldest first
  series: PnlSeries[]; // one per company when 2+ are chosen (else empty)
}

export const portfolioApi = {
  getPortfolio: () => portfolioRequest<Portfolio>("/portfolio"),
  getHoldings: () => portfolioRequest<Holding[]>("/portfolio/holdings"),
  // Feature 10. `symbols` limits the P/L history to those companies (empty = all).
  getPnl: (days = 90, symbols: string[] = []) =>
    portfolioRequest<PnlReport>(
      `/portfolio/pnl?days=${days}` +
        (symbols.length
          ? `&symbols=${encodeURIComponent(symbols.join(","))}`
          : ""),
    ),
};
