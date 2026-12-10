// Feature 11: Portfolio Equity and Account Summary · Owner: Jubair
// UML: Portfolio (totalEquity, marginableEquity, debtRatio)
//    + Wallet (ledgerBalance, availableBalance, purchasePower)
import { Injectable } from '@nestjs/common';
import { PortfolioModel } from './portfolio.model';
import { WalletModel } from './wallet.model';
import { round } from './quote.model';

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
  // Wallet balances (Feature 2)
  ledgerBalance: number;
  availableBalance: number;
  purchasePower: number;

  // Portfolio equity & marginability (Feature 8)
  totalEquity: number;
  marginableEquity: number;
  nonMarginableMarketValue: number;
  marginableMarketValue: number;
  totalMarketValue: number;
  totalCost: number;

  // Debt (simulator has no margin loans yet — always 0, still displayed)
  debt: number;
  debtRatio: number;

  // Performance snapshot
  unrealizedPnl: number;
  realizedPnl: number;
  returnPct: number;

  // Breakdown counts & holdings
  holdingsCount: number;
  marginableCount: number;
  nonMarginableCount: number;
  holdings: SummaryHoldingRow[];
}

@Injectable()
export class AccountSummaryModel {
  constructor(
    private readonly portfolioModel: PortfolioModel,
    private readonly walletModel: WalletModel,
  ) {}

  async getSummary(userId: string): Promise<AccountSummary> {
    const [portfolio, wallet] = await Promise.all([
      this.portfolioModel.getPortfolio(userId),
      this.walletModel.getWallet(userId),
    ]);

    const walletRec = wallet as unknown as Record<string, unknown>;
    const portfolioRec = portfolio as unknown as Record<string, unknown>;

    const ledgerBalance = round(
      Number(walletRec.ledgerBalance ?? walletRec.balance ?? 0),
    );
    const availableBalance = round(
      Number(walletRec.availableBalance ?? ledgerBalance),
    );
    // Without margin loans, purchase power equals available cash balance
    const purchasePower = round(
      Number(walletRec.purchasePower ?? availableBalance),
    );

    const rawHoldings = (
      Array.isArray(portfolioRec.holdings) ? portfolioRec.holdings : []
    ) as Array<Record<string, unknown>>;

    let marginableMarketValue = 0;
    let nonMarginableMarketValue = 0;
    let totalCost = 0;
    let marginableCount = 0;
    let nonMarginableCount = 0;

    for (const h of rawHoldings) {
      const mv = Number(h.marketValue ?? 0);
      const cost = Number(h.totalCost ?? 0);
      const isMarginable = Boolean(h.marginable);
      totalCost += cost;
      if (isMarginable) {
        marginableMarketValue += mv;
        marginableCount += 1;
      } else {
        nonMarginableMarketValue += mv;
        nonMarginableCount += 1;
      }
    }

    const totalMarketValue = round(
      Number(
        portfolioRec.marketValue ??
          portfolioRec.totalMarketValue ??
          marginableMarketValue + nonMarginableMarketValue,
      ),
    );

    const totalEquity = round(
      Number(portfolioRec.totalEquity ?? ledgerBalance + totalMarketValue),
    );

    const marginableEquity = round(
      Number(
        portfolioRec.marginableEquity ?? ledgerBalance + marginableMarketValue,
      ),
    );

    // No margin loans yet in the simulator
    const debt = 0;
    const debtRatio = 0;

    const unrealizedPnl = round(
      Number(portfolioRec.unrealizedPnl ?? totalMarketValue - totalCost),
    );
    const realizedPnl = round(Number(portfolioRec.realizedPnl ?? 0));
    const returnPct = round(Number(portfolioRec.returnPct ?? 0));

    const holdings: SummaryHoldingRow[] = rawHoldings
      .map((h) => {
        const mv = round(Number(h.marketValue ?? 0));
        const cost = round(Number(h.totalCost ?? 0));
        const upnl = round(Number(h.unrealizedPnl ?? mv - cost));
        const weightPct =
          totalEquity > 0 ? round((mv / totalEquity) * 100) : 0;

        return {
          symbol: String(h.symbol ?? ''),
          name: String(h.name ?? h.companyName ?? h.symbol ?? ''),
          quantity: Number(h.quantity ?? 0),
          marketValue: mv,
          totalCost: cost,
          unrealizedPnl: upnl,
          marginable: Boolean(h.marginable),
          weightPct,
        };
      })
      .sort((a, b) => b.marketValue - a.marketValue);

    return {
      ledgerBalance,
      availableBalance,
      purchasePower,
      totalEquity,
      marginableEquity,
      nonMarginableMarketValue: round(nonMarginableMarketValue),
      marginableMarketValue: round(marginableMarketValue),
      totalMarketValue,
      totalCost: round(totalCost),
      debt,
      debtRatio,
      unrealizedPnl,
      realizedPnl,
      returnPct,
      holdingsCount: holdings.length,
      marginableCount,
      nonMarginableCount,
      holdings,
    };
  }
}