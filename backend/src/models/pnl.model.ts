// Feature 10: Portfolio Profit and Loss Analysis · Owner: Nehal · Sprint 3
// UML: Portfolio (realizedPnl, unrealizedPnl, returnPct, getPnlHistory), Holding (pnlPct)
// and PnlPoint. No new table: built from trades, holdings and daily_quotes.
// Feature 8 shows what you hold now; this adds P/L per company (including companies sold
// completely) and how P/L moved over time. Totals come from PortfolioModel (Feature 8) so
// both pages always show the same numbers; prices come from QuoteModel (Feature 5).
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { supabase } from '../config';
import { HoldingModel, type Holding } from './holding.model';
import { PortfolioModel } from './portfolio.model';
import { QuoteModel, round } from './quote.model';

// P/L for one company the user has ever traded.
export interface CompanyPnl {
  symbol: string;
  name: string | null;
  quantity: number; // still held (0 when sold completely)
  invested: number; // everything bought, including commission
  totalCost: number; // cost of the shares still held
  marketValue: number | null; // null when the company has no price yet
  realizedPnl: number; // sum of realized P/L on this company's sells
  unrealizedPnl: number | null;
  unrealizedPct: number | null; // UML Holding.pnlPct(): unrealized ÷ cost held
  totalPnl: number; // realized + unrealized
  pnlPct: number | null; // totalPnl ÷ invested × 100
}

// One day on the P/L chart (UML PnlPoint).
export interface PnlPoint {
  date: string;
  totalCost: number; // cost of the shares held at that day's close
  marketValue: number; // their value at that day's closing prices
  realizedPnl: number; // running total up to this day
  unrealizedPnl: number;
  invested: number; // everything bought up to this day, incl. commission
}

// One company's own history, for comparing companies on the chart.
export interface PnlSeries {
  symbol: string;
  points: PnlPoint[];
}

export interface PnlReport {
  totalCost: number; // total securities cost (shares held)
  marketValue: number; // total market value
  realizedPnl: number; // UML realizedPnl()
  unrealizedPnl: number; // UML unrealizedPnl()
  totalPnl: number; // realized + unrealized
  pnlPct: number; // UML returnPct(): totalPnl ÷ totalCost × 100
  unrealizedPct: number; // unrealized ÷ cost of shares held
  realizedPct: number | null; // realized ÷ cost of shares sold (null: nothing sold yet)
  invested: number; // everything ever bought, including commission
  commission: number; // all commission paid on buys and sells
  days: number; // length of the history
  byCompany: CompanyPnl[]; // biggest total P/L first
  historyOf: string[]; // companies the history is limited to (empty = all)
  history: PnlPoint[]; // UML getPnlHistory(days), oldest first
  series: PnlSeries[]; // one history per company when 2+ are chosen (else empty)
}

interface TradeRow {
  symbol: string;
  side: 'buy' | 'sell';
  quantity: number;
  fee: number;
  total: number; // buy: paid incl. commission; sell: received after commission
  realizedPnl: number;
  day: string; // trading day (Dhaka date)
}

// Running totals for one company while reading its trades.
interface Tally {
  invested: number;
  realized: number;
  costSold: number;
  commission: number;
}

interface Close {
  date: string;
  close: number;
}

const PAGE = 1000; // rows per request (the database's limit)

@Injectable()
export class PnlModel {
  constructor(
    private readonly portfolioModel: PortfolioModel,
    private readonly holdingModel: HoldingModel,
    private readonly quoteModel: QuoteModel,
  ) {}

  // `only`: companies the history is limited to (empty = all). Totals and the
  // per-company table always cover the whole portfolio.
  async getReport(
    userId: string,
    days: number,
    only: string[] = [],
  ): Promise<PnlReport> {
    const period = Math.min(Math.max(Math.round(days) || 90, 7), 3650);
    const [portfolio, trades] = await Promise.all([
      this.portfolioModel.getPortfolio(userId),
      this.findTrades(userId),
    ]);

    const tallies = new Map<string, Tally>();
    for (const t of trades) {
      const tally = tallies.get(t.symbol) ?? {
        invested: 0,
        realized: 0,
        costSold: 0,
        commission: 0,
      };
      tally.commission += t.fee;
      if (t.side === 'buy') tally.invested += t.total;
      else {
        tally.realized += t.realizedPnl;
        tally.costSold += t.total - t.realizedPnl; // what the sold shares had cost
      }
      tallies.set(t.symbol, tally);
    }

    const held = new Map(portfolio.holdings.map((h) => [h.symbol, h]));
    const symbols = [...new Set([...tallies.keys(), ...held.keys()])];
    const names = await this.namesOf(symbols.filter((s) => !held.get(s)?.name));
    const byCompany = symbols
      .map((s) =>
        this.companyPnl(s, held.get(s), tallies.get(s), names.get(s) ?? null),
      )
      .sort((a, b) => b.totalPnl - a.totalPnl);

    const chosen = only.filter((s) => symbols.includes(s));
    const closes = await this.loadCloses(
      chosen.length ? chosen : symbols,
      period,
    );

    const all = [...tallies.values()];
    const costSold = sum(all.map((t) => t.costSold));
    return {
      totalCost: portfolio.totalCost,
      marketValue: portfolio.marketValue,
      realizedPnl: portfolio.realizedPnl,
      unrealizedPnl: portfolio.unrealizedPnl,
      totalPnl: round(portfolio.realizedPnl + portfolio.unrealizedPnl),
      pnlPct: portfolio.returnPct,
      unrealizedPct: portfolio.totalCost
        ? round((portfolio.unrealizedPnl / portfolio.totalCost) * 100)
        : 0,
      realizedPct: costSold
        ? round((portfolio.realizedPnl / costSold) * 100)
        : null,
      invested: round(sum(all.map((t) => t.invested))),
      commission: round(sum(all.map((t) => t.commission))),
      days: period,
      byCompany,
      historyOf: chosen,
      history: this.getPnlHistory(
        chosen.length
          ? trades.filter((t) => chosen.includes(t.symbol))
          : trades,
        closes,
        period,
      ),
      series:
        chosen.length > 1
          ? chosen.map((symbol) => ({
              symbol,
              points: this.getPnlHistory(
                trades.filter((t) => t.symbol === symbol),
                closes,
                period,
              ),
            }))
          : [],
    };
  }

  // Daily closes for these companies, with a little extra history so every company
  // has a close to start from.
  private async loadCloses(
    symbols: string[],
    days: number,
  ): Promise<Map<string, Close[]>> {
    const closes = new Map<string, Close[]>();
    await Promise.all(
      symbols.map(async (s) => {
        const prices = await this.quoteModel.findHistory(s, days + 30);
        closes.set(
          s,
          prices.map((p) => ({ date: p.date, close: Number(p.close) })),
        );
      }),
    );
    return closes;
  }

  private companyPnl(
    symbol: string,
    h: Holding | undefined,
    tally: Tally | undefined,
    name: string | null,
  ): CompanyPnl {
    const realized = round(tally?.realized ?? 0);
    const invested = round(tally?.invested ?? h?.totalCost ?? 0);
    const unrealized = h ? h.unrealizedPnl : 0;
    const total = round(realized + (unrealized ?? 0));
    return {
      symbol,
      name: h?.name ?? name,
      quantity: h?.quantity ?? 0,
      invested,
      totalCost: h?.totalCost ?? 0,
      marketValue: h ? h.marketValue : 0,
      realizedPnl: realized,
      unrealizedPnl: unrealized,
      unrealizedPct:
        h && h.lastPrice !== null
          ? this.holdingModel.pnlPct(h.quantity, h.averageCost, h.lastPrice)
          : null,
      totalPnl: total,
      pnlPct: invested ? round((total / invested) * 100) : null,
    };
  }

  // UML getPnlHistory(days): replays the trades day by day and values the shares held at
  // each day's closing prices. A company with no price that day keeps its last close.
  private getPnlHistory(
    trades: TradeRow[],
    allCloses: Map<string, Close[]>,
    days: number,
  ): PnlPoint[] {
    if (!trades.length) return [];
    const since = dhakaDate(new Date(Date.now() - days * 86_400_000));
    const first = trades[0].day;
    const traded = new Set(trades.map((t) => t.symbol));
    const closes = new Map(
      [...allCloses].filter(([symbol]) => traded.has(symbol)),
    );

    const dates = [...new Set([...closes.values()].flat().map((p) => p.date))]
      .filter((d) => d >= since && d >= first)
      .sort();
    // Trades after the latest day with prices (e.g. a sale on a weekend) get a final
    // point of their own, valued at the latest closes, so the chart ends where the
    // totals are.
    const lastTradeDay = trades[trades.length - 1].day;
    if (lastTradeDay >= since && lastTradeDay > (dates[dates.length - 1] ?? ''))
      dates.push(lastTradeDay);

    const holding = new Map<string, { quantity: number; cost: number }>();
    const priceAt = new Map<string, number>(); // index into closes, per company
    let realized = 0;
    let invested = 0;
    let next = 0; // next trade to apply
    const points: PnlPoint[] = [];

    for (const date of dates) {
      for (; next < trades.length && trades[next].day <= date; next++) {
        const t = trades[next];
        const h = holding.get(t.symbol) ?? { quantity: 0, cost: 0 };
        if (t.side === 'buy') {
          h.quantity += t.quantity;
          h.cost += t.total;
          invested += t.total;
        } else if (h.quantity > 0) {
          const sold = Math.min(t.quantity, h.quantity);
          h.cost -= (h.cost / h.quantity) * sold; // average cost of the shares sold
          h.quantity -= sold;
          realized += t.realizedPnl;
        }
        holding.set(t.symbol, h);
      }

      let cost = 0;
      let value = 0;
      for (const [symbol, h] of holding) {
        if (h.quantity <= 0) continue;
        const list = closes.get(symbol) ?? [];
        let i = priceAt.get(symbol) ?? -1;
        while (i + 1 < list.length && list[i + 1].date <= date) i++;
        priceAt.set(symbol, i);
        cost += h.cost;
        value += i >= 0 ? h.quantity * list[i].close : h.cost; // no price yet: at cost
      }
      points.push({
        date,
        totalCost: round(cost),
        marketValue: round(value),
        realizedPnl: round(realized),
        unrealizedPnl: round(value - cost),
        invested: round(invested),
      });
    }
    return points;
  }

  // Every trade of the user, oldest first. Shares brought in by a portfolio import
  // (Feature 15) count as bought at their statement cost on the import day.
  private async findTrades(userId: string): Promise<TradeRow[]> {
    const rows: TradeRow[] = await this.importedAsTrades(userId);
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase()
        .from('trades')
        .select(
          'symbol,side,quantity::text,fee::text,total::text,realized_pnl::text,created_at',
        )
        .eq('user_id', userId)
        .order('created_at')
        .order('id')
        .range(from, from + PAGE - 1);
      if (error || !data)
        throw new ServiceUnavailableException(
          'P/L analysis is temporarily unavailable',
        );
      for (const t of data)
        rows.push({
          symbol: t.symbol,
          side: t.side,
          quantity: Number(t.quantity),
          fee: Number(t.fee),
          total: Number(t.total),
          realizedPnl: Number(t.realized_pnl ?? 0),
          day: dhakaDate(new Date(t.created_at)),
        });
      if (data.length < PAGE)
        return rows.sort((a, b) => a.day.localeCompare(b.day)); // stable: imports first
    }
  }

  // The confirmed import's holdings, as buys on the day it was confirmed.
  private async importedAsTrades(userId: string): Promise<TradeRow[]> {
    const { data, error } = await supabase()
      .from('portfolio_imports')
      .select('confirmed_at, imported_holdings(symbol,quantity,average_cost)')
      .eq('user_id', userId)
      .eq('status', 'confirmed');
    if (error || !data) return []; // e.g. before the Sprint 4 tables exist
    return data.flatMap((imp) =>
      (
        (imp.imported_holdings ?? []) as {
          symbol: string;
          quantity: number;
          average_cost: number;
        }[]
      ).map((h) => ({
        symbol: h.symbol,
        side: 'buy' as const,
        quantity: Number(h.quantity),
        fee: 0,
        total: round(Number(h.quantity) * Number(h.average_cost)),
        realizedPnl: 0,
        day: dhakaDate(new Date(imp.confirmed_at as string)),
      })),
    );
  }

  // Names of companies the user no longer holds.
  private async namesOf(symbols: string[]): Promise<Map<string, string>> {
    if (!symbols.length) return new Map();
    const { data } = await supabase()
      .from('companies')
      .select('symbol,name')
      .in('symbol', symbols);
    return new Map(
      (data ?? []).map((c) => [c.symbol as string, c.name as string]),
    );
  }
}

// The trading day a moment falls on (Dhaka is UTC+6 all year).
function dhakaDate(d: Date) {
  return new Date(d.getTime() + 6 * 3_600_000).toISOString().slice(0, 10);
}

function sum(values: number[]) {
  return values.reduce((s, v) => s + v, 0);
}
