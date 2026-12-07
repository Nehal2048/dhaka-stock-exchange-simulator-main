// Feature 11: Portfolio Equity and Account Summary · Owner: Jubair · Sprint 4
// Backend: backend/src/controllers/account-summary.controller.ts (UML Portfolio + Wallet)
import { portfolioRequest } from "./portfolio-api";

export interface AccountSummary {
  totalEquity: number;
  marketValue: number;
  totalCost: number;
  ledgerBalance: number;
  availableBalance: number;
  reservedBalance: number;
  purchasePower: number;
  marginableEquity: number;
  debt: number;
  debtRatio: number;
  holdingsCount: number;
  cashPct: number;
  asOf: string | null;
}

export const accountSummaryApi = {
  // Uses the portfolio's request helper, so the wallet's authenticator check works the same.
  get: () => portfolioRequest<AccountSummary>("/portfolio/summary"),
};
