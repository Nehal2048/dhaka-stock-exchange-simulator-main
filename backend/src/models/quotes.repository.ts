// Feature 5: Individual Company Details and Stock Analysis · Owner: Jubair
// Reads companies and daily_quotes from Supabase (company_latest_quotes view for the latest session).
import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { supabase } from '../config';

export interface CompanyFinancialDetails {
  symbol: string;
  name: string;
  sector: string;
  category: string;
  marginable: boolean;
  listingYear: number | null;
  // Optional profile columns; null until added to the companies table.
  isin: string | null;
  scripCode: string | null;
  instrument: string | null;
  headquarters: string | null;
  // Latest session (null when the company has no prices yet).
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
  // Fundamentals
  eps: number;
  peRatio: number | null;
  navPerShare: number;
  faceValue: number;
  sharesOutstandingMn: number;
  paidUpCapitalMn: number;
  marketCapMn: number | null;
  lastDividendPct: number;
}

export interface PriceHistory {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  trades: number;
}

@Injectable()
export class QuotesRepository {
  async findBySymbol(symbol: string): Promise<CompanyFinancialDetails | null> {
    // The view only lists companies that have prices, so fall back to the company alone.
    let row = await this.single('company_latest_quotes', symbol);
    row ??= await this.single('companies', symbol);
    if (!row) return null;

    const ltp: number | null = row.ltp ?? null;
    const ycp: number | null = row.ycp ?? null;
    return {
      symbol: row.symbol,
      name: row.name,
      sector: row.sector,
      category: row.category,
      marginable: row.marginable,
      listingYear: row.listing_year ?? null,
      isin: row.isin ?? null,
      scripCode: row.scrip_code ?? null,
      instrument: row.instrument ?? null,
      headquarters: row.headquarters ?? null,
      sessionDate: row.session_date ?? null,
      ltp,
      open: row.open ?? null,
      close: ltp,
      ycp,
      high: row.high ?? null,
      low: row.low ?? null,
      volume: row.volume ?? null,
      value: row.value ?? null,
      trades: row.trades ?? null,
      change: ltp !== null && ycp ? round(ltp - ycp) : null,
      changePct: ltp !== null && ycp ? round(((ltp - ycp) / ycp) * 100) : null,
      week52High: row.week_52_high ?? null,
      week52Low: row.week_52_low ?? null,
      eps: row.eps,
      peRatio: ltp !== null && row.eps > 0 ? round(ltp / row.eps) : null,
      navPerShare: row.nav_per_share,
      faceValue: row.face_value,
      sharesOutstandingMn: row.shares_outstanding_mn,
      paidUpCapitalMn: round(row.face_value * row.shares_outstanding_mn),
      marketCapMn: ltp !== null ? round(ltp * row.shares_outstanding_mn) : null,
      lastDividendPct: row.last_dividend_pct,
    };
  }

  // Daily open/high/low/close for the last `days` days, oldest first.
  async getHistory(symbol: string, days: number): Promise<PriceHistory[]> {
    const since = new Date();
    since.setDate(since.getDate() - Math.min(Math.max(days, 1), 3650));
    const { data, error } = await supabase()
      .from('daily_quotes')
      .select('session_date, open, high, low, ltp, volume, trades')
      .eq('symbol', symbol)
      .gte('session_date', since.toISOString().slice(0, 10))
      .order('session_date');
    if (error) throw new InternalServerErrorException(error.message);
    return data.map((q) => ({
      date: q.session_date,
      open: q.open,
      high: q.high,
      low: q.low,
      close: q.ltp,
      volume: q.volume,
      trades: q.trades,
    }));
  }

  private async single(table: string, symbol: string) {
    const { data, error } = await supabase()
      .from(table)
      .select('*')
      .eq('symbol', symbol)
      .maybeSingle();
    if (error) throw new InternalServerErrorException(error.message);
    return data;
  }
}

function round(value: number) {
  return Math.round(value * 100) / 100;
}
