// Feature 4: Daily Market Overview · Owner: Jubair · Sprint 2
// UML: DailyMarketSummary (DailyMarketSummary ..> DailyQuote : summarises)
// Database: view daily_market_overview (totals calculated from daily_quotes, plus the
// DSEX/DS30/DSES values uploaded to daily_market_summaries).
// PLACEHOLDER: replace each "not implemented" body.
import { Injectable, NotImplementedException } from '@nestjs/common';
import type { Quote } from './quote.model';

export interface DailyMarketSummary {
  sessionDate: string;
  dsex: number | null; // null until index values are uploaded for that day
  ds30: number | null;
  dses: number | null;
  turnover: number;
  volume: number;
  transactions: number;
  advancing: number;
  declining: number;
  unchanged: number;
}

// UML topGainers/topLosers return DailyQuote[]: one day's Quote (quote.model.ts)
// plus the company it belongs to (Company *-- DailyQuote).
export type CompanyQuote = Quote & { symbol: string; name: string };

@Injectable()
export class MarketSummaryModel {
  // TODO: latest row of daily_market_overview (or the given date).
  async findSummary(date?: string): Promise<DailyMarketSummary> {
    throw new NotImplementedException(
      'Market overview is not built yet (Feature 4)',
    );
  }

  // UML topGainers(limit): biggest % rises on that session (daily_quotes + companies).
  async topGainers(limit: number, date?: string): Promise<CompanyQuote[]> {
    throw new NotImplementedException(
      'Market overview is not built yet (Feature 4)',
    );
  }

  // UML topLosers(limit): biggest % falls on that session.
  async topLosers(limit: number, date?: string): Promise<CompanyQuote[]> {
    throw new NotImplementedException(
      'Market overview is not built yet (Feature 4)',
    );
  }
}
