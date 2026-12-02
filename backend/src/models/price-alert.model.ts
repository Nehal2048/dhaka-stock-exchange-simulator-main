// Feature 18: Price Alerts and Market Notifications · Owner: Tahmid · Sprint 3
// UML: PriceAlert (User *-- PriceAlert --* Company) · Table: price_alerts
// Latest prices come from QuoteModel.getLatestPrice (Jubair's quote.model.ts): inject it
// and call it, don't copy it.
// PLACEHOLDER: replace each "not implemented" body.
import { Injectable, NotImplementedException } from '@nestjs/common';

// One alert: "tell me when GP goes above 300".
export interface PriceAlert {
  id: number;
  symbol: string;
  name: string | null; // company name
  targetPrice: number; // UML targetPrice
  direction: string; // UML direction: 'above' or 'below'
  triggered: boolean; // UML triggered
  triggeredAt: string | null; // UML triggeredAt
  read: boolean; // UML read
  createdAt: string;
  lastPrice: number | null; // latest closing price
}

@Injectable()
export class PriceAlertModel {
  // TODO: the user's alerts, newest first, with name and latest price.
  // Call checkAll(userId) first so an alert whose price already crossed shows as triggered.
  async findByUser(userId: string): Promise<PriceAlert[]> {
    throw new NotImplementedException(
      'Price alerts are not built yet (Feature 18)',
    );
  }

  // TODO: insert (user_id, symbol, target_price, direction).
  async create(
    userId: string,
    symbol: string,
    targetPrice: number,
    direction: string,
  ): Promise<PriceAlert> {
    throw new NotImplementedException(
      'Price alerts are not built yet (Feature 18)',
    );
  }

  async delete(userId: string, id: number): Promise<void> {
    throw new NotImplementedException(
      'Price alerts are not built yet (Feature 18)',
    );
  }

  // UML markRead(): the user has seen this triggered alert.
  async markRead(userId: string, id: number): Promise<void> {
    throw new NotImplementedException(
      'Price alerts are not built yet (Feature 18)',
    );
  }

  // Triggered alerts the user hasn't read yet (badge on the bell in the site header).
  async countUnread(userId: string): Promise<number> {
    throw new NotImplementedException(
      'Price alerts are not built yet (Feature 18)',
    );
  }

  // UML check(price): true when `price` has reached the target in the alert's direction
  // (above: price >= target, below: price <= target).
  check(alert: Pick<PriceAlert, 'targetPrice' | 'direction'>, price: number): boolean {
    throw new NotImplementedException(
      'Price alerts are not built yet (Feature 18)',
    );
  }

  // Marks every untriggered alert whose latest price passes check() as triggered (sets
  // triggered_at) and returns how many it triggered. Only that user's alerts when userId
  // is given. Feature 7 (Nehal, market-sync.model.ts) calls checkAll() after every sync.
  async checkAll(userId?: string): Promise<number> {
    throw new NotImplementedException(
      'Price alerts are not built yet (Feature 18)',
    );
  }
}
