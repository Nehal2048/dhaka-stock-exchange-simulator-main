// Feature 10: Portfolio Profit and Loss Analysis · Owner: Nehal · Sprint 3
// UML: Portfolio (realizedPnl, unrealizedPnl, returnPct, getPnlHistory), Holding (pnlPct)
// and PnlPoint. No new table: built from trades (realized_pnl), holdings and daily_quotes.
// Feature 8 shows what you hold now; this adds P/L per company (including companies sold
// completely) and how P/L moved over time. Uses PortfolioModel, HoldingModel, TradeModel
// and QuoteModel: call them, don't copy them.
// PLACEHOLDER: replace the "not implemented" body.
import { Injectable, NotImplementedException } from '@nestjs/common';

// P/L for one company the user has ever traded.
export interface CompanyPnl {
  symbol: string;
  name: string | null;
  quantity: number; // still held (0 when sold completely)
  totalCost: number; // cost of the shares still held
  marketValue: number | null;
  realizedPnl: number; // sum of realized_pnl on this company's sells
  unrealizedPnl: number | null;
  totalPnl: number; // realized + unrealized
  pnlPct: number | null; // UML Holding.pnlPct(): totalPnl ÷ everything bought × 100
}

// One day on the P/L chart (UML PnlPoint).
export interface PnlPoint {
  date: string;
  totalCost: number;
  marketValue: number;
  realizedPnl: number; // running total up to this day
  unrealizedPnl: number;
}

export interface PnlReport {
  totalCost: number; // total securities cost
  marketValue: number; // total market value
  realizedPnl: number; // UML realizedPnl()
  unrealizedPnl: number; // UML unrealizedPnl()
  totalPnl: number;
  pnlPct: number; // UML returnPct()
  byCompany: CompanyPnl[];
  history: PnlPoint[]; // UML getPnlHistory(days), oldest first
}

@Injectable()
export class PnlModel {
  async getReport(userId: string, days: number): Promise<PnlReport> {
    throw new NotImplementedException(
      'P/L analysis is not built yet (Feature 10)',
    );
  }
}
