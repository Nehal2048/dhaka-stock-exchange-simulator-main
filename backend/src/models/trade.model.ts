import { Injectable, NotImplementedException } from '@nestjs/common';
import { QuoteModel } from './quote.model';
import { WalletModel } from './wallet.model';

// Feature 6: Virtual Buy and Sell Trading
// Owner: Nehal · Sprint 1 · Tables: database/07_trading.sql (trades, holdings)
//
// Uses other features through their models:
//   WalletModel (Toha, Feature 2): getAvailableBalance, debit, credit
//   QuoteModel (Jubair, Feature 5): getLatestPrice
// Until those are built they throw "not implemented"; this file shouldn't need to change when they are.

@Injectable()
export class TradeModel {
  constructor(
    private readonly walletModel: WalletModel,
    private readonly quoteModel: QuoteModel,
  ) {}

  // Check: enough available cash for price × quantity + fees.
  async buy(
    userId: string,
    symbol: string,
    quantity: number,
  ): Promise<unknown> {
    throw new NotImplementedException('Trading is not built yet (Feature 6)');
  }

  // Check: enough saleable shares in holdings.
  async sell(
    userId: string,
    symbol: string,
    quantity: number,
  ): Promise<unknown> {
    throw new NotImplementedException('Trading is not built yet (Feature 6)');
  }

  // Shares the user owns (needed to validate sells; Feature 8 builds the full portfolio page later).
  async findHoldings(userId: string): Promise<unknown[]> {
    throw new NotImplementedException('Trading is not built yet (Feature 6)');
  }

  async findTrades(userId: string): Promise<unknown[]> {
    throw new NotImplementedException('Trading is not built yet (Feature 6)');
  }
}
