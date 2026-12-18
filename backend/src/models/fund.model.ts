// Feature 19: Mutual Funds and ETFs Information Directory · Owner: Tahmid · Sprint 4
// UML: Fund *-- FundNav · Tables: funds, fund_navs
import {
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { supabase } from '../config';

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

interface FundRow {
  symbol: string;
  name: string;
  type: string;
  manager: string | null;
  nav: number | string | null;
  market_price: number | string | null;
  expense_ratio: number | string | null;
}

interface FundNavRow {
  nav_date: string;
  nav: number | string;
}

function toNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function computeDiscountPct(
  marketPrice: number | null,
  nav: number | null,
): number | null {
  if (marketPrice === null || nav === null || nav === 0) return null;
  return Number((((marketPrice - nav) / nav) * 100).toFixed(2));
}

function mapFundRow(row: FundRow, fallbackNav: number | null = null): Fund {
  const nav = toNumber(row.nav) ?? fallbackNav;
  const marketPrice = toNumber(row.market_price);
  const expenseRatio = toNumber(row.expense_ratio);

  return {
    symbol: row.symbol,
    name: row.name,
    type: row.type,
    manager: row.manager ?? null,
    nav,
    marketPrice,
    discountPct: computeDiscountPct(marketPrice, nav),
    expenseRatio,
  };
}

@Injectable()
export class FundModel {
  // Every fund, optionally filtered by type and a search on symbol/name/manager.
  async findAll(type?: string, search?: string): Promise<Fund[]> {
    let query = supabase()
      .from('funds')
      .select('symbol, name, type, manager, nav, market_price, expense_ratio')
      .order('symbol', { ascending: true });

    const normalizedType = type?.trim().toLowerCase();
    if (normalizedType === 'mutual_fund' || normalizedType === 'etf') {
      query = query.eq('type', normalizedType);
    }

    const cleanSearch = search?.trim().replace(/[,()]/g, '');
    if (cleanSearch) {
      query = query.or(
        `symbol.ilike.%${cleanSearch}%,name.ilike.%${cleanSearch}%,manager.ilike.%${cleanSearch}%`,
      );
    }

    const { data, error } = await query;

    if (error) {
      throw new InternalServerErrorException('Failed to fetch funds directory');
    }

    return ((data ?? []) as FundRow[]).map((row) => mapFundRow(row));
  }

  // One fund with its NAV history for the last `days` days; 404 for an unknown code.
  async findBySymbol(symbol: string, days: number): Promise<FundDetails> {
    const normalizedSymbol = symbol.trim().toUpperCase();

    const { data: fundData, error: fundError } = await supabase()
      .from('funds')
      .select('symbol, name, type, manager, nav, market_price, expense_ratio')
      .eq('symbol', normalizedSymbol)
      .maybeSingle();

    if (fundError) {
      throw new InternalServerErrorException('Failed to fetch fund details');
    }

    if (!fundData) {
      throw new NotFoundException(`Fund ${normalizedSymbol} not found`);
    }

    const lookbackDays = Math.max(1, Math.min(Math.floor(days) || 365, 3650));
    const sinceDate = new Date();
    sinceDate.setDate(sinceDate.getDate() - lookbackDays);
    const sinceIso = sinceDate.toISOString().slice(0, 10);

    const { data: navRows, error: navError } = await supabase()
      .from('fund_navs')
      .select('nav_date, nav')
      .eq('symbol', normalizedSymbol)
      .gte('nav_date', sinceIso)
      .order('nav_date', { ascending: true });

    if (navError) {
      throw new InternalServerErrorException('Failed to fetch fund NAV history');
    }

    const history: FundNav[] = ((navRows ?? []) as FundNavRow[])
      .map((row) => ({
        date: row.nav_date,
        nav: Number(row.nav),
      }))
      .filter((row) => Number.isFinite(row.nav));

    let returnPct: number | null = null;
    if (history.length >= 2 && history[0].nav > 0) {
      const firstNav = history[0].nav;
      const lastNav = history[history.length - 1].nav;
      returnPct = Number((((lastNav - firstNav) / firstNav) * 100).toFixed(2));
    }

    const latestHistoryNav =
      history.length > 0 ? history[history.length - 1].nav : null;

    const fund = mapFundRow(fundData as FundRow, latestHistoryNav);

    return {
      ...fund,
      history,
      returnPct,
    };
  }
}