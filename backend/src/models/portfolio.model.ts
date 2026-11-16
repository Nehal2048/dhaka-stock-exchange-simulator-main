// Feature 8: Portfolio and Holdings Management · Owner: Nehal · Sprint 2
// UML: Portfolio (User 1--1 Portfolio, Portfolio o-- Holding, Portfolio ..> Wallet)
// Derived, not stored: built from holdings, trades (Order) and the wallet.
//
// Features 10 (P/L analysis) and 11 (equity & account summary) extend this class later,
// so keep the UML method names as the field names below.
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { supabase } from '../config';
import { HoldingModel, type Holding } from './holding.model';
import { round } from './quote.model';
import { WalletModel } from './wallet.model';

export interface Portfolio {
  holdings: Holding[];
  totalCost: number; // UML totalCost(): sum of holdings' totalCost
  marketValue: number; // UML marketValue(): sum of holdings' marketValue
  realizedPnl: number; // UML realizedPnl(): sum of realized_pnl on sell orders (trades table)
  unrealizedPnl: number; // UML unrealizedPnl(): marketValue − totalCost
  totalEquity: number; // UML totalEquity(): marketValue + wallet ledger balance
  marginableEquity: number; // UML marginableEquity(): marketValue of marginable holdings
  returnPct: number; // UML returnPct(): (realized + unrealized) ÷ totalCost × 100
  cashBalance: number; // wallet ledger balance used in totalEquity (Portfolio ..> Wallet)
}

@Injectable()
export class PortfolioModel {
  constructor(
    private readonly holdingModel: HoldingModel,
    private readonly walletModel: WalletModel,
  ) {}

  async getPortfolio(userId: string): Promise<Portfolio> {
    const [holdings, wallet, realizedPnl] = await Promise.all([
      this.holdingModel.findByUser(userId),
      this.walletModel.getWallet(userId),
      this.realizedPnl(userId),
    ]);
    // A holding with no price yet counts at cost, so it adds no gain or loss.
    const valueOf = (h: Holding) => h.marketValue ?? h.totalCost;

    const totalCost = round(sum(holdings.map((h) => h.totalCost)));
    const marketValue = round(sum(holdings.map(valueOf)));
    const unrealizedPnl = round(marketValue - totalCost);
    const cashBalance = Number(wallet.ledgerBalance);
    return {
      holdings,
      totalCost,
      marketValue,
      realizedPnl,
      unrealizedPnl,
      totalEquity: round(marketValue + cashBalance),
      marginableEquity: round(
        sum(holdings.filter((h) => h.marginable).map(valueOf)),
      ),
      returnPct:
        totalCost === 0
          ? 0
          : round(((realizedPnl + unrealizedPnl) / totalCost) * 100),
      cashBalance: round(cashBalance),
    };
  }

  // Sum of realized_pnl over every sell (all of them, not just the latest page of trades).
  private async realizedPnl(userId: string): Promise<number> {
    const { data, error } = await supabase()
      .from('trades')
      .select('realized_pnl::text')
      .eq('user_id', userId)
      .eq('side', 'sell');
    if (error || !data)
      throw new ServiceUnavailableException(
        'Portfolio is temporarily unavailable',
      );
    return round(sum(data.map((t) => Number(t.realized_pnl ?? 0))));
  }
}

function sum(values: number[]) {
  return values.reduce((s, v) => s + v, 0);
}
