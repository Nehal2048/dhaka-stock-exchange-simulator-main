// Feature 19: Mutual Funds and ETFs Information Directory · Owner: Tahmid · Sprint 4
// UML: Fund *-- FundNav · Tables: funds, fund_navs
// PLACEHOLDER: replace each "not implemented" body.
import { Injectable, NotImplementedException } from '@nestjs/common';

// One fund in the directory.
export interface Fund {
  symbol: string; // UML symbol, e.g. 1JANATAMF
  name: string;
  type: string; // UML type: 'mutual_fund' or 'etf'
  manager: string | null; // asset manager
  nav: number | null; // latest net asset value per unit
  marketPrice: number | null; // latest trading price
  discountPct: number | null; // (marketPrice − nav) ÷ nav × 100; negative = trades below NAV
  expenseRatio: number | null; // % per year, where available
}

// One day of NAV history (UML FundNav).
export interface FundNav {
  date: string;
  nav: number;
}

export interface FundDetails extends Fund {
  history: FundNav[]; // UML getNavHistory(days), oldest first
  returnPct: number | null; // NAV change over the period
}

@Injectable()
export class FundModel {
  // TODO: every fund, optionally filtered by type and a search on symbol/name/manager.
  async findAll(type?: string, search?: string): Promise<Fund[]> {
    throw new NotImplementedException(
      'Funds directory is not built yet (Feature 19)',
    );
  }

  // TODO: one fund with its NAV history for the last `days` days; 404 for an unknown code.
  async findBySymbol(symbol: string, days: number): Promise<FundDetails> {
    throw new NotImplementedException(
      'Funds directory is not built yet (Feature 19)',
    );
  }
}
