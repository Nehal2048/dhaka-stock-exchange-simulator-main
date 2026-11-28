// Feature 4: Daily Market Overview · Owner: Jubair
// UML: DailyMarketSummary ..> DailyQuote
import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { supabase } from '../config';
import { round } from './quote.model';

export interface MarketMover {
  symbol: string;
  name: string;
  ltp: number;
  ycp: number;
  change: number;
  changePct: number;
  volume: number;
}

export interface MarketOverview {
  sessionDate: string | null;
  dsex: number | null;
  ds30: number | null;
  dses: number | null;
  totalTurnover: number;
  totalVolume: number;
  totalTrades: number;
  advancing: number;
  declining: number;
  unchanged: number;
  topGainers: MarketMover[];
  topLosers: MarketMover[];
}

interface OverviewRow {
  session_date: string;
  dsex: number | null;
  ds30: number | null;
  dses: number | null;
  total_turnover: number | null;
  total_volume: number | null;
  total_trades: number | null;
  advancing: number | null;
  declining: number | null;
  unchanged: number | null;
}

interface DailyQuoteJoinRow {
  symbol: string;
  ltp: number;
  ycp: number;
  volume: number;
  companies: { name: string } | { name: string }[] | null;
}

@Injectable()
export class MarketSummaryModel {
async getOverview(moverLimit = 5): Promise<MarketOverview> {
    const { data, error: summaryError } = await supabase()
      .from('daily_market_overview')
      .select('*')
      .order('session_date', { ascending: false })
      .limit(1)
      .maybeSingle<Record<string, unknown>>();

    if (summaryError) {
      throw new InternalServerErrorException(summaryError.message);
    }

    if (!data) {
      return {
        sessionDate: null,
        dsex: null,
        ds30: null,
        dses: null,
        totalTurnover: 0,
        totalVolume: 0,
        totalTrades: 0,
        advancing: 0,
        declining: 0,
        unchanged: 0,
        topGainers: [],
        topLosers: [],
      };
    }

    const toNum = (v: unknown): number | null =>
      v === null || v === undefined ? null : Number(v);

    const sessionDate = String(data.session_date);
    const { topGainers, topLosers } = await this.getTopMovers(
      sessionDate,
      moverLimit,
    );

    return {
      sessionDate,
      dsex: toNum(data.dsex ?? data.dsex_index),
      ds30: toNum(data.ds30 ?? data.ds30_index),
      dses: toNum(data.dses ?? data.dses_index),
      totalTurnover:
        toNum(data.total_turnover ?? data.turnover ?? data.total_value ?? data.value) ?? 0,
      totalVolume: toNum(data.total_volume ?? data.volume) ?? 0,
      totalTrades: toNum(data.total_trades ?? data.trades) ?? 0,
      advancing: toNum(data.advancing ?? data.advanced ?? data.advances) ?? 0,
      declining: toNum(data.declining ?? data.declined ?? data.declines) ?? 0,
      unchanged: toNum(data.unchanged) ?? 0,
      topGainers,
      topLosers,
    };
  }

  private async getTopMovers(
    sessionDate: string,
    limit: number,
  ): Promise<{ topGainers: MarketMover[]; topLosers: MarketMover[] }> {
    const { data, error } = await supabase()
      .from('daily_quotes')
      .select('symbol, ltp, ycp, volume, companies(name)')
      .eq('session_date', sessionDate)
      .returns<DailyQuoteJoinRow[]>();

    if (error) {
      throw new InternalServerErrorException(error.message);
    }

    const movers: MarketMover[] = (data ?? [])
      .filter((row) => row.ycp > 0 && row.ltp !== null)
      .map((row) => {
        const change = round(row.ltp - row.ycp);
        const changePct = round((change / row.ycp) * 100);
        const companyName = Array.isArray(row.companies)
          ? row.companies[0]?.name
          : row.companies?.name;

        return {
          symbol: row.symbol,
          name: companyName ?? row.symbol,
          ltp: row.ltp,
          ycp: row.ycp,
          change,
          changePct,
          volume: row.volume,
        };
      });

    const topGainers = movers
      .filter((m) => m.change > 0)
      .sort((a, b) => b.changePct - a.changePct)
      .slice(0, limit);

    const topLosers = movers
      .filter((m) => m.change < 0)
      .sort((a, b) => a.changePct - b.changePct)
      .slice(0, limit);

    return { topGainers, topLosers };
  }
}