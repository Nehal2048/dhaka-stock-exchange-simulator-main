import { Injectable, NotImplementedException } from '@nestjs/common';

// Feature 5: Individual Company Details and Stock Analysis
// Owner: Jubair · Sprint 1 · Tables: daily_quotes and the company_latest_quotes view
// (both already in database/01_market.sql); sample data goes in database/06_quotes_seed.sql.
//
// Nehal's TradeModel (Feature 6) calls getLatestPrice to price buy and sell orders.
// Keep that method name and its parameters.

@Injectable()
export class QuoteModel {
  // One company plus its latest prices (company_latest_quotes view).
  async findCompanyDetails(symbol: string): Promise<unknown> {
    throw new NotImplementedException(
      'Company details are not built yet (Feature 5)',
    );
  }

  // Daily prices for the price chart, newest last.
  async findHistory(symbol: string, days: number): Promise<unknown[]> {
    throw new NotImplementedException(
      'Price history is not built yet (Feature 5)',
    );
  }

  // Latest traded price (LTP), used to price trades.
  async getLatestPrice(symbol: string): Promise<number> {
    throw new NotImplementedException('Prices are not built yet (Feature 5)');
  }
}
