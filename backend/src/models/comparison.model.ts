// Feature 13: Stock Comparison and Financial Ratios · Owner: Jubair · Sprint 3
// UML: Company (peRatio, pbRatio, dividendYield, marketCap) and DailyQuote. No new table:
// use CompanyModel.findCompanyDetails (already has peRatio, marketCapMn) and
// QuoteModel.findHistory. Call them, don't copy them.
// PLACEHOLDER: replace the "not implemented" body.
import { Injectable, NotImplementedException } from '@nestjs/common';

// One company in the comparison.
export interface ComparedCompany {
  symbol: string;
  name: string;
  sector: string;
  category: string;
  ltp: number | null;
  changePct: number | null; // today
  periodReturnPct: number | null; // first close to last close in the chosen period
  avgVolume: number | null; // average daily volume in the period
  eps: number;
  navPerShare: number;
  peRatio: number | null; // UML peRatio(): ltp ÷ eps (null when eps <= 0)
  pbRatio: number | null; // UML pbRatio(): ltp ÷ navPerShare
  dividendYield: number | null; // UML dividendYield(): lastDividendPct × faceValue ÷ ltp (%)
  marketCapMn: number | null; // UML marketCap(): ltp × sharesOutstandingMn
  history: { date: string; close: number; volume: number }[]; // oldest first, for the chart
}

@Injectable()
export class ComparisonModel {
  // TODO: 2 to 4 different symbols (400 otherwise), each with its ratios and `days` of history.
  async compare(symbols: string[], days: number): Promise<ComparedCompany[]> {
    throw new NotImplementedException(
      'Stock comparison is not built yet (Feature 13)',
    );
  }
}
