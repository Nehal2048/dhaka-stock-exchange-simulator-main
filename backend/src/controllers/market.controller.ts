// Feature 4: Daily Market Overview · Owner: Jubair
import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth.guard';
import { MarketSummaryModel } from '../models/market-summary.model';

@Controller('market')
@UseGuards(AuthGuard)
export class MarketController {
  constructor(private readonly marketSummaryModel: MarketSummaryModel) {}

  // GET /api/market/overview?limit=5
  @Get('overview')
  getOverview(@Query('limit') limit?: string) {
    const parsedLimit = Math.min(Math.max(Number(limit) || 5, 1), 20);
    return this.marketSummaryModel.getOverview(parsedLimit);
  }
}