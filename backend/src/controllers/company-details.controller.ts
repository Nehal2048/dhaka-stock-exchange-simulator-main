import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth.guard';
import { QuoteModel } from '../models/quote.model';

// Feature 5: Individual Company Details and Stock Analysis
// Owner: Jubair · Sprint 1
//
// Owns the routes /api/companies/:symbol/...
// GET /api/companies (the list) belongs to Tahmid in companies.controller.ts.

@Controller('companies/:symbol')
@UseGuards(AuthGuard)
export class CompanyDetailsController {
  constructor(private readonly quoteModel: QuoteModel) {}

  @Get()
  findOne(@Param('symbol') symbol: string) {
    return this.quoteModel.findCompanyDetails(symbol);
  }

  // e.g. GET /api/companies/GP/history?days=365
  @Get('history')
  findHistory(@Param('symbol') symbol: string, @Query('days') days = '365') {
    return this.quoteModel.findHistory(symbol, Number(days));
  }
}
