// Feature 8: Portfolio and Holdings Management · Owner: Nehal · Sprint 2
// UML: Holding (User *-- Holding --* Company) · Table: holdings
//
// Quantities, cost and latest price come from TradeModel.findHoldings (Feature 6, same
// holdings table, so the trade panel and this page always agree). This model adds the
// company's marginability and the three UML calculations.
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { supabase } from '../config';
import { round } from './quote.model';
import { TradeModel } from './trade.model';

// One company the user owns shares in (UML attributes + what the holdings page shows).
export interface Holding {
  symbol: string;
  name: string | null;
  quantity: number;
  saleableQuantity: number;
  averageCost: number; // per share, including the buy commission
  lastPrice: number | null; // market rate
  marginable: boolean; // marginability classification (companies.marginable)
  totalCost: number; // UML totalCost()
  marketValue: number | null; // UML marketValue(price)
  unrealizedPnl: number | null; // UML unrealizedPnl(price)
}
@Injectable()
export class HoldingModel {
  constructor(private readonly tradeModel: TradeModel) {}

  // Every holding with company name, marginable flag and latest price; largest first.
  async findByUser(userId: string, verifySource = false): Promise<Holding[]> {
    const rows = await this.tradeModel.findHoldings(userId, undefined, verifySource);
    if (rows.length === 0) return [];

    const { data, error } = await supabase()
      .from('companies')
      .select('symbol,marginable')
      .in(
        'symbol',
        rows.map((r) => r.symbol),
      );
    if (error)
      throw new ServiceUnavailableException(
        'Holdings are temporarily unavailable',
      );
    const marginable = new Map(
      (data ?? []).map((c) => [c.symbol, Boolean(c.marginable)]),
    );

    return rows
      .map((r) => {
        const quantity = Number(r.quantity);
        const averageCost = Number(r.averageCost);
        const price = r.lastPrice === null ? null : Number(r.lastPrice);
        return {
          symbol: r.symbol,
          name: r.name,
          quantity,
          saleableQuantity: Number(r.saleableQuantity),
          averageCost: round(averageCost),
          lastPrice: price,
          marginable: marginable.get(r.symbol) ?? false,
          totalCost: this.totalCost(quantity, averageCost),
          marketValue:
            price === null ? null : this.marketValue(quantity, price),
          unrealizedPnl:
            price === null
              ? null
              : this.unrealizedPnl(quantity, averageCost, price),
        };
      })
      .sort(
        (a, b) =>
          (b.marketValue ?? b.totalCost) - (a.marketValue ?? a.totalCost),
      );
  }

  // UML totalCost(): quantity × averageCost
  totalCost(quantity: number, averageCost: number): number {
    return round(quantity * averageCost);
  }

  // UML marketValue(price): quantity × price
  marketValue(quantity: number, price: number): number {
    return round(quantity * price);
  }

  // UML unrealizedPnl(price): marketValue(price) − totalCost()
  unrealizedPnl(quantity: number, averageCost: number, price: number): number {
    return round(
      this.marketValue(quantity, price) - this.totalCost(quantity, averageCost),
    );
  }

  // UML pnlPct(price): unrealizedPnl(price) ÷ totalCost() × 100 (Feature 10)
  pnlPct(quantity: number, averageCost: number, price: number): number {
    const cost = this.totalCost(quantity, averageCost);
    return cost
      ? round((this.unrealizedPnl(quantity, averageCost, price) / cost) * 100)
      : 0;
  }
}
