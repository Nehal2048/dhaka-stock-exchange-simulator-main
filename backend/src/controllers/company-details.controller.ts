import { Controller, Get, Param, Query, Render, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth.guard';
import { CompanyDetailsService } from '../services/company-details.service';

@Controller('companies/:symbol')
@UseGuards(AuthGuard)
export class CompanyDetailsController {
  constructor(private readonly detailsService: CompanyDetailsService) {}

  @Get()
  @Render('companies/details')
  async getCompanyDetails(
    @Param('symbol') symbol: string, 
    @Query('days') days: string = '30'
  ) {
    const analysis = await this.detailsService.getCompleteStockAnalysis(symbol, Number(days));
    
    // Returns a view-model object directly to the Handlebars template
    return {
      symbol: symbol.toUpperCase(),
      details: analysis.details,
      historyJson: JSON.stringify(analysis.history),
      selectedDays: days
    };
  }
}