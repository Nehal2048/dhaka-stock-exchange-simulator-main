// Feature 12: Personal Watchlist · Owner: Jubair · Sprint 2
// UML: WatchListItem (User *-- WatchListItem --* Company) · Table: watchlist_items
// PLACEHOLDER: replace each "not implemented" body.
import { Injectable, NotImplementedException } from '@nestjs/common';

// One saved company with its latest available price movement.
export interface WatchListItem {
  symbol: string;
  name: string;
  addedAt: string; // UML addedAt
  lastPrice: number | null;
  change: number | null; // vs yesterday's close
  changePct: number | null;
}

@Injectable()
export class WatchlistModel {
  // TODO: watchlist_items for the user, newest first, with each company's latest quote
  // (QuoteModel.getLatestQuote, quote.model.ts).
  async findByUser(userId: string): Promise<WatchListItem[]> {
    throw new NotImplementedException(
      'Watchlist is not built yet (Feature 12)',
    );
  }

  // TODO: insert (user_id, symbol); adding a company twice should not be an error.
  async add(userId: string, symbol: string): Promise<void> {
    throw new NotImplementedException(
      'Watchlist is not built yet (Feature 12)',
    );
  }

  async remove(userId: string, symbol: string): Promise<void> {
    throw new NotImplementedException(
      'Watchlist is not built yet (Feature 12)',
    );
  }

  // For the star button on a company page.
  async contains(userId: string, symbol: string): Promise<boolean> {
    throw new NotImplementedException(
      'Watchlist is not built yet (Feature 12)',
    );
  }
}
