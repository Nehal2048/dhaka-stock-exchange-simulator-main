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
  addedAt: string;
  ltp: number | null;
  change: number | null;
  changePct: number | null;
  volume: number | null;
  sessionDate: string | null;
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
      .select('symbol, created_at, companies(name, sector)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .returns<WatchlistRow[]>();

    if (error) {
      throw new InternalServerErrorException(error.message);
    }

    const rows = data ?? [];

    return Promise.all(
      rows.map(async (row) => {
        const quote = await this.quoteModel.getLatestQuote(row.symbol);
        const company = Array.isArray(row.companies)
          ? row.companies[0]
          : row.companies;

        return {
          symbol: row.symbol,
          name: company?.name ?? row.symbol,
          sector: company?.sector ?? '—',
          addedAt: row.created_at,
          ltp: quote?.close ?? null,
          change: quote?.change ?? null,
          changePct: quote?.changePct ?? null,
          volume: quote?.volume ?? null,
          sessionDate: quote?.date ?? null,
        };
      }),
    );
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