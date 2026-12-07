// Feature 19: Mutual Funds and ETFs Information Directory · Owner: Tahmid · Sprint 4
import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth.guard';
import { FundModel } from '../models/fund.model';

@Controller('funds')
@UseGuards(AuthGuard)
export class FundsController {
  constructor(private readonly fundModel: FundModel) {}

  // GET /api/funds?type=etf&q=icb -> the directory
  @Get()
  findAll(@Query('type') type?: string, @Query('q') q?: string) {
    return this.fundModel.findAll(type, q);
  }

  // GET /api/funds/1JANATAMF?days=365 -> one fund with its NAV history
  @Get(':symbol')
  findOne(@Param('symbol') symbol: string, @Query('days') days = '365') {
    return this.fundModel.findBySymbol(
      symbol.toUpperCase(),
      Number(days) || 365,
    );
  }
}
