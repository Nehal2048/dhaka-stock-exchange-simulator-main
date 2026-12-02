// Feature 13: Stock Comparison and Financial Ratios · Owner: Jubair · Sprint 3
import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth.guard';
import { ComparisonModel } from '../models/comparison.model';

@Controller('compare')
@UseGuards(AuthGuard)
export class CompareController {
  constructor(private readonly comparisonModel: ComparisonModel) {}

  // GET /api/compare?symbols=GP,BATBC,SQURPHARMA&days=365
  @Get()
  compare(@Query('symbols') symbols = '', @Query('days') days = '365') {
    return this.comparisonModel.compare(
      symbols
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean),
      Number(days) || 365,
    );
  }
}
