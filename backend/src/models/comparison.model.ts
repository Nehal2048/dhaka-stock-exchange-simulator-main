// Feature 13: Stock Comparison and Financial Ratios · Owner: Jubair
// UML: Company (peRatio, pbRatio, dividendYield, marketCap) + DailyQuote
import { BadRequestException, Injectable } from '@nestjs/common';
import { CompanyModel } from './company.model';
import { PriceHistory, QuoteModel, round } from './quote.model';

export interface ComparedCompany {
  symbol: string;
  name: string;
  sector: string;
  category: string;
  marginable: boolean;
  sessionDate: string | null;
  ltp: number | null;
  open: number | null;
  close: number | null;
  ycp: number | null;
  high: number | null;
  low: number | null;
  volume: number | null;
  value: number | null;
  trades: number | null;
  change: number | null;
  changePct: number | null;
  week52High: number | null;
  week52Low: number | null;
  eps: number;
  peRatio: number | null;
  pbRatio: number | null;
  navPerShare: number;
  faceValue: number;
  marketCapMn: number | null;
  paidUpCapitalMn: number;
  sharesOutstandingMn: number;
  lastDividendPct: number;
  dividendYieldPct: number | null;
  periodReturnPct: number | null;
  avgDailyVolume: number | null;
  history: PriceHistory[];
}

export interface ComparisonResult {
  days: number;
  companies: ComparedCompany[];
}

@Injectable()
export class ComparisonModel {
  constructor(
    private readonly companyModel: CompanyModel,
    private readonly quoteModel: QuoteModel,
  ) {}

  async compare(rawSymbols: string[], days = 365): Promise<ComparisonResult> {
    const symbols = Array.from(
      new Set(
        rawSymbols
          .map((s) => s.trim().toUpperCase())
          .filter((s) => s.length > 0),
      ),
    );

    if (symbols.length < 2 || symbols.length > 4) {
      throw new BadRequestException(
        'Please select between 2 and 4 unique companies to compare.',
      );
    }

    const clampedDays = Math.min(Math.max(Math.floor(days) || 365, 7), 3650);

    const companies = await Promise.all(
      symbols.map(async (symbol): Promise<ComparedCompany> => {
        const [details, history] = await Promise.all([
          this.companyModel.findCompanyDetails(symbol),
          this.quoteModel.findHistory(symbol, clampedDays),
        ]);

        const pbRatio =
          details.ltp !== null && details.navPerShare > 0
            ? round(details.ltp / details.navPerShare)
            : null;

        // DSE dividend % is declared on face value (typically BDT 10)
        const cashDividendPerShare =
          details.lastDividendPct > 0 && details.faceValue > 0
            ? (details.lastDividendPct / 100) * details.faceValue
            : 0;

        const dividendYieldPct =
          details.ltp !== null && details.ltp > 0 && cashDividendPerShare > 0
            ? round((cashDividendPerShare / details.ltp) * 100)
            : null;

        const firstClose = history.length > 0 ? history[0].close : null;
        const lastClose =
          history.length > 0 ? history[history.length - 1].close : null;

        const periodReturnPct =
          firstClose !== null && lastClose !== null && firstClose > 0
            ? round(((lastClose - firstClose) / firstClose) * 100)
            : null;

        const avgDailyVolume =
          history.length > 0
            ? Math.round(
                history.reduce((sum, pt) => sum + pt.volume, 0) /
                  history.length,
              )
            : null;

        return {
          symbol: details.symbol,
          name: details.name,
          sector: details.sector,
          category: details.category,
          marginable: details.marginable,
          sessionDate: details.sessionDate,
          ltp: details.ltp,
          open: details.open,
          close: details.close,
          ycp: details.ycp,
          high: details.high,
          low: details.low,
          volume: details.volume,
          value: details.value,
          trades: details.trades,
          change: details.change,
          changePct: details.changePct,
          week52High: details.week52High,
          week52Low: details.week52Low,
          eps: details.eps,
          peRatio: details.peRatio,
          pbRatio,
          navPerShare: details.navPerShare,
          faceValue: details.faceValue,
          marketCapMn: details.marketCapMn,
          paidUpCapitalMn: details.paidUpCapitalMn,
          sharesOutstandingMn: details.sharesOutstandingMn,
          lastDividendPct: details.lastDividendPct,
          dividendYieldPct,
          periodReturnPct,
          avgDailyVolume,
          history,
        };
      }),
    );

    return { days: clampedDays, companies };
  }
}