import { Injectable, NotFoundException } from '@nestjs/common';
import { QuotesRepository } from '../models/quotes.repository';

@Injectable()
export class CompanyDetailsService {
  constructor(private readonly quotesRepo: QuotesRepository) {}

  async getCompanyDetails(symbol: string) {
    const formattedSymbol = symbol.toUpperCase();
    const details = await this.quotesRepo.findBySymbol(formattedSymbol);
    if (!details) {
      throw new NotFoundException(`No company with ticker ${formattedSymbol}`);
    }
    return details;
  }

  getHistory(symbol: string, days: number) {
    return this.quotesRepo.getHistory(symbol.toUpperCase(), days);
  }
}
