// Feature 12: Personal Watchlist · Owner: Jubair
// UML: User *-- WatchListItem --* Company
import {
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { supabase } from '../config';
import { QuoteModel } from './quote.model';

export interface WatchlistEntry {
  symbol: string;
  name: string;
  sector: string;
  // Same company columns as the Companies table (null if the company row is missing).
  category: string | null;
  marginable: boolean | null;
  listingYear: number | null;
  faceValue: number | null;
  sharesOutstandingMn: number | null;
  eps: number | null;
  navPerShare: number | null;
  lastDividendPct: number | null;
  addedAt: string;
  ltp: number | null;
  change: number | null;
  changePct: number | null;
  volume: number | null;
  sessionDate: string | null;
}

// The companies columns the watchlist reads (embedded via companies(*)).
interface CompanyColumns {
  name?: string;
  sector?: string;
  category?: string;
  marginable?: boolean;
  listing_year?: number;
  face_value?: number;
  shares_outstanding_mn?: number;
  eps?: number;
  nav_per_share?: number;
  last_dividend_pct?: number;
}

interface WatchlistRow {
  symbol: string;
  created_at: string;
  companies:
    | { name: string; sector: string }
    | { name: string; sector: string }[]
    | null;
}

@Injectable()
export class WatchlistModel {
  constructor(private readonly quoteModel: QuoteModel) {}

async findByUser(userId: string): Promise<WatchlistEntry[]> {
    const { data, error } = await supabase()
      .from('watchlist_items')
      .select('*, companies(*)')
      .eq('user_id', userId);

    if (error) {
      throw new InternalServerErrorException(error.message);
    }

    const rows = (data ?? []) as Array<Record<string, unknown>>;

    const entries = await Promise.all(
      rows.map(async (row) => {
        const symbol = String(row.symbol);
        const quote = await this.quoteModel.getLatestQuote(symbol);
        const rawCompany = row.companies as
          | CompanyColumns
          | CompanyColumns[]
          | null
          | undefined;
        const company = Array.isArray(rawCompany) ? rawCompany[0] : rawCompany;
        const addedAt = String(row.added_at ?? row.created_at ?? '');

        return {
          symbol,
          name: company?.name ?? symbol,
          sector: company?.sector ?? '—',
          category: company?.category ?? null,
          marginable: company?.marginable ?? null,
          listingYear: company?.listing_year ?? null,
          faceValue: company?.face_value ?? null,
          sharesOutstandingMn: company?.shares_outstanding_mn ?? null,
          eps: company?.eps ?? null,
          navPerShare: company?.nav_per_share ?? null,
          lastDividendPct: company?.last_dividend_pct ?? null,
          addedAt,
          ltp: quote?.close ?? null,
          change: quote?.change ?? null,
          changePct: quote?.changePct ?? null,
          volume: quote?.volume ?? null,
          sessionDate: quote?.date ?? null,
        };
      }),
    );

    return entries.sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  }

  async isWatched(userId: string, symbol: string): Promise<{ watched: boolean }> {
    const cleanSymbol = symbol.toUpperCase();
    const { data, error } = await supabase()
      .from('watchlist_items')
      .select('symbol')
      .eq('user_id', userId)
      .eq('symbol', cleanSymbol)
      .maybeSingle();

    if (error) {
      throw new InternalServerErrorException(error.message);
    }

    return { watched: Boolean(data) };
  }

  async add(userId: string, symbol: string): Promise<{ symbol: string; watched: true }> {
    const cleanSymbol = symbol.toUpperCase();

    // Verify company exists before adding
    const { data: company, error: companyError } = await supabase()
      .from('companies')
      .select('symbol')
      .eq('symbol', cleanSymbol)
      .maybeSingle();

    if (companyError) {
      throw new InternalServerErrorException(companyError.message);
    }
    if (!company) {
      throw new NotFoundException(`Company ${cleanSymbol} not found`);
    }

    const { error } = await supabase()
      .from('watchlist_items')
      .upsert(
        { user_id: userId, symbol: cleanSymbol },
        { onConflict: 'user_id,symbol', ignoreDuplicates: true },
      );

    if (error) {
      throw new InternalServerErrorException(error.message);
    }

    return { symbol: cleanSymbol, watched: true };
  }

  async remove(userId: string, symbol: string): Promise<{ symbol: string; watched: false }> {
    const cleanSymbol = symbol.toUpperCase();
    const { error } = await supabase()
      .from('watchlist_items')
      .delete()
      .eq('user_id', userId)
      .eq('symbol', cleanSymbol);

    if (error) {
      throw new InternalServerErrorException(error.message);
    }

    return { symbol: cleanSymbol, watched: false };
  }
}