// Feature 5: Individual Company Details and Stock Analysis · Owner: Jubair
// Returns JSON for the Next.js page (frontend/app/companies/[symbol]).
import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth.guard';
import { CompanyDetailsService } from '../services/company-details.service';

@Controller('companies/:symbol')
@UseGuards(AuthGuard)
export class CompanyDetailsController {
  constructor(private readonly detailsService: CompanyDetailsService) {}

  // GET /api/companies/GP
  @Get()
  getCompanyDetails(@Param('symbol') symbol: string) {
    return this.detailsService.getCompanyDetails(symbol);
  }

  // GET /api/companies/GP/history?days=365 (daily open/high/low/close, volume, trades)
  @Get('history')
  getHistory(
    @Param('symbol') symbol: string,
    @Query('days') days: string = '365',
  ) {
    return this.detailsService.getHistory(symbol, Number(days) || 365);
  }
}
