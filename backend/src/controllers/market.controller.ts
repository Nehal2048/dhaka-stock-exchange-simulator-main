// Feature 4: Daily Market Overview · Owner: Jubair · Sprint 2
import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth.guard';
import { MarketSummaryModel } from '../models/market-summary.model';

@Controller('market')
@UseGuards(AuthGuard)
export class MarketController {
  constructor(private readonly marketSummaryModel: MarketSummaryModel) {}

  // GET /api/market/summary?date=2026-10-29 (latest session when no date)
  @Get('summary')
  getSummary(@Query('date') date?: string) {
    return this.marketSummaryModel.findSummary(date);
  }

  // GET /api/market/gainers?limit=10&date=...
  @Get('gainers')
  getGainers(@Query('limit') limit = '10', @Query('date') date?: string) {
    return this.marketSummaryModel.topGainers(Number(limit) || 10, date);
  }

  // GET /api/market/losers?limit=10&date=...
  @Get('losers')
  getLosers(@Query('limit') limit = '10', @Query('date') date?: string) {
    return this.marketSummaryModel.topLosers(Number(limit) || 10, date);
  }
}
