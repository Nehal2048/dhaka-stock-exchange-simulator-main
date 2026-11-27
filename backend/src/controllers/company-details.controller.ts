// Feature 5: Individual Company Details and Stock Analysis · Owner: Jubair
// Returns JSON for the Next.js page (frontend/app/companies/[symbol]).
import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth.guard';
import { CompanyModel } from '../models/company.model';
import { QuoteModel } from '../models/quote.model';

@Controller('companies/:symbol')
@UseGuards(AuthGuard)
export class CompanyDetailsController {
  constructor(
    private readonly companyModel: CompanyModel,
    private readonly quoteModel: QuoteModel,
  ) {}

  // GET /api/companies/GP -> company information + latest prices and ratios
  @Get()
  getCompanyDetails(@Param('symbol') symbol: string) {
    return this.companyModel.findCompanyDetails(symbol);
  }

  // GET /api/companies/GP/history?days=365 (daily open/high/low/close, volume, trades)
  @Get('history')
  getHistory(
    @Param('symbol') symbol: string,
    @Query('days') days: string = '365',
  ) {
    return this.quoteModel.findHistory(symbol, Number(days) || 365);
  }
}
