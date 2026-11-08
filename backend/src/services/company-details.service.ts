import { Injectable, NotFoundException } from '@nestjs/common';
import { QuotesRepository } from '../models/quotes.repository';

@Injectable()
export class CompanyDetailsService {
  constructor(private readonly quotesRepo: QuotesRepository) {}

  async getCompleteStockAnalysis(symbol: string, days: number) {
    const formattedSymbol = symbol.toUpperCase();
    
    const details = await this.quotesRepo.findBySymbol(formattedSymbol);
    if (!details) {
      throw new NotFoundException(`Market data for ticker ${formattedSymbol} is unavailable`);
    }

    const history = await this.quotesRepo.getRawHistory(formattedSymbol, details.ltp, days);

    return { details, history };
  }
}