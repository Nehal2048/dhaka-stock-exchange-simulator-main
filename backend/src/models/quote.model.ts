// Feature 5: Individual Company Details and Stock Analysis · Owner: Jubair
// UML: DailyQuote. Price data only: one trading day's prices for one company
// (table daily_quotes). Company information lives in company.model.ts.
import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { supabase } from '../config';

// One trading session for one company.
export interface Quote {
  date: string;
  ycp: number; // yesterday's closing price
  open: number;
  high: number;
  low: number;
  close: number; // last traded price (LTP)
  volume: number;
  value: number;
  trades: number;
  change: number | null; // close − ycp
  changePct: number | null;
}

// One day on the price chart.
export interface PriceHistory {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  trades: number;
}

export interface PriceRange {
  high: number;
  low: number;
}

interface QuoteRow {
  session_date: string;
  ycp: number;
  open: number;
  high: number;
  low: number;
  ltp: number;
  volume: number;
  value: number;
  trades: number;
}

@Injectable()
export class QuoteModel {
  // The most recent session, or null if the company has no prices yet.
  async getLatestQuote(symbol: string): Promise<Quote | null> {
    const { data, error } = await supabase()
      .from('daily_quotes')
      .select('session_date, ycp, open, high, low, ltp, volume, value, trades')
      .eq('symbol', symbol.toUpperCase())
      .order('session_date', { ascending: false })
      .limit(1)
      .maybeSingle<QuoteRow>();
    if (error) throw new InternalServerErrorException(error.message);
    if (!data) return null;
    const change = data.ycp ? round(data.ltp - data.ycp) : null;
    return {
      date: data.session_date,
      ycp: data.ycp,
      open: data.open,
      high: data.high,
      low: data.low,
      close: data.ltp,
      volume: data.volume,
      value: data.value,
      trades: data.trades,
      change,
      changePct: change !== null ? round((change / data.ycp) * 100) : null,
    };
  }

  // Latest traded price (LTP); null when the company has no prices yet.
  async getLatestPrice(symbol: string): Promise<number | null> {
    return (await this.getLatestQuote(symbol))?.close ?? null;
  }

  // Highest high and lowest low in the year up to `asOf` (the latest session).
  async get52WeekRange(
    symbol: string,
    asOf: string,
  ): Promise<PriceRange | null> {
    const since = new Date(asOf);
    since.setFullYear(since.getFullYear() - 1);
    const { data, error } = await supabase()
      .from('daily_quotes')
      .select('high, low')
      .eq('symbol', symbol.toUpperCase())
      .gt('session_date', since.toISOString().slice(0, 10))
      .lte('session_date', asOf);
    if (error) throw new InternalServerErrorException(error.message);
    if (!data.length) return null;
    return {
      high: Math.max(...data.map((d) => d.high)),
      low: Math.min(...data.map((d) => d.low)),
    };
  }

  // Daily open/high/low/close for the last `days` days, oldest first (price chart).
  async findHistory(symbol: string, days: number): Promise<PriceHistory[]> {
    const since = new Date();
    since.setDate(since.getDate() - Math.min(Math.max(days, 1), 3650));
    const { data, error } = await supabase()
      .from('daily_quotes')
      .select('session_date, open, high, low, ltp, volume, trades')
      .eq('symbol', symbol.toUpperCase())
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
}

export function round(value: number) {
  return Math.round(value * 100) / 100;
}
