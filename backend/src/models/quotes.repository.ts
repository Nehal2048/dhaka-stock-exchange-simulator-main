import { Injectable } from '@nestjs/common';

export interface CompanyFinancialDetails {
  symbol: string;
  ltp: number;
  open: number;
  close: number;
  high: number;
  low: number;
  volume: number;
  peRatio: number;
  eps: number;
  marketCap: string;
}

export interface PriceHistory {
  date: string;
  price: number;
}

@Injectable()
export class QuotesRepository {
  // HARDCODED: replace with live DSE market feed.
  private readonly mockDetails: Record<string, CompanyFinancialDetails> = {
    'GP': { symbol: 'GP', ltp: 285.50, open: 282.00, close: 283.40, high: 286.00, low: 280.10, volume: 154000, peRatio: 12.4, eps: 23.02, marketCap: '385.4B' },
    'BATBC': { symbol: 'BATBC', ltp: 518.20, open: 523.60, close: 523.60, high: 525.00, low: 515.00, volume: 85000, peRatio: 15.2, eps: 34.10, marketCap: '279.8B' },
    'SQUAREPHARMA': { symbol: 'SQUAREPHARMA', ltp: 210.40, open: 209.00, close: 210.00, high: 211.50, low: 208.00, volume: 320000, peRatio: 14.1, eps: 15.20, marketCap: '210.5B' }
  };

  async findBySymbol(symbol: string): Promise<CompanyFinancialDetails | null> {
    return this.mockDetails[symbol] || null;
  }

  async getRawHistory(symbol: string, basePrice: number, days: number): Promise<PriceHistory[]> {
    const history: PriceHistory[] = [];
    const now = new Date();
    
    for (let i = days; i >= 0; i--) {
      const date = new Date(now);
      date.setDate(date.getDate() - i);
      
      const randomFluctuation = (Math.random() * 4) - 2;
      const trend = Math.sin(i / 5) * 5;
      
      history.push({
        date: date.toISOString().split('T')[0],
        price: parseFloat((basePrice + trend + randomFluctuation).toFixed(2))
      });
    }
    return history;
  }
}