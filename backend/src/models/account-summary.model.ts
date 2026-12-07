// Feature 11: Portfolio Equity and Account Summary · Owner: Jubair · Sprint 4
// UML: Portfolio (totalEquity, marginableEquity, debtRatio) and Wallet (ledgerBalance,
// availableBalance, purchasePower). No new table: build it from PortfolioModel.getPortfolio
// (Feature 8) and WalletModel.getWallet (Feature 2). Call them, don't copy them.
// PLACEHOLDER: replace the "not implemented" body.
import { Injectable, NotImplementedException } from '@nestjs/common';

// The account summary a broker statement shows, for the fields this simulator supports.
export interface AccountSummary {
  totalEquity: number; // UML Portfolio.totalEquity(): market value + ledger balance
  marketValue: number; // value of the shares held
  totalCost: number; // what those shares cost
  ledgerBalance: number; // UML Wallet.ledgerBalance: all cash
  availableBalance: number; // UML Wallet.availableBalance: cash free to use
  reservedBalance: number; // cash held for pending activity
  purchasePower: number; // UML Wallet.purchasePower()
  marginableEquity: number; // UML Portfolio.marginableEquity()
  debt: number; // the simulator has no margin loans, so 0 for now
  debtRatio: number; // UML Portfolio.debtRatio(): debt ÷ total equity × 100
  holdingsCount: number;
  cashPct: number; // share of equity held as cash (%)
  asOf: string | null; // trading day of the prices used
}

@Injectable()
export class AccountSummaryModel {
  async getSummary(userId: string): Promise<AccountSummary> {
    throw new NotImplementedException(
      'Account summary is not built yet (Feature 11)',
    );
  }
}
